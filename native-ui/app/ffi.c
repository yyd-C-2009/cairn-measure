// Cairn Measure native-ui · Windows 文件与异步子进程桩
// 说明：
//  - 路径一律 UTF-8 进、UTF-16 宽字符系统 API 出（支持中文路径）；
//  - 读/写走 Win32 CreateFileW，写入采用“同目录临时文件 + MoveFileExW 替换”，
//    失败时保留原文件不动；
//  - 异步子进程：CreateProcessW 启动 batch.exe --json <file>，stdout 重定向到
//    临时文件，主循环定时 poll 退出码（不阻塞 UI 线程）；
//  - 仅 Windows 实现；非 Windows 返回失败，由上层退化到进程内计算。
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#if defined(_WIN32)
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <objbase.h>
#include <wchar.h>

extern void *moonbit_make_bytes(int size, int value);

static wchar_t *cairn_wide(const char *s) {
  if (s == NULL) return NULL;
  int n = MultiByteToWideChar(CP_UTF8, 0, s, -1, NULL, 0);
  if (n <= 0) return NULL;
  wchar_t *w = (wchar_t *)malloc(sizeof(wchar_t) * (size_t)n);
  if (w == NULL) return NULL;
  MultiByteToWideChar(CP_UTF8, 0, s, -1, w, n);
  return w;
}

static void *cairn_bytes(const char *data, int len) {
  if (len < 0) len = 0;
  void *out = moonbit_make_bytes(len, 0);
  if (out != NULL && len > 0 && data != NULL) {
    memcpy(out, data, (size_t)len);
  }
  return out;
}

static char *cairn_utf8(const wchar_t *w) {
  if (w == NULL) return NULL;
  int n = WideCharToMultiByte(CP_UTF8, 0, w, -1, NULL, 0, NULL, NULL);
  if (n <= 0) return NULL;
  char *out = (char *)malloc((size_t)n);
  if (out == NULL) return NULL;
  WideCharToMultiByte(CP_UTF8, 0, w, -1, out, n, NULL, NULL);
  return out;
}

// COM STA 初始化：native-gui 的 UIA provider 声明 UseComThreading，UI 线程
// 需先进入 STA，UIA 才会把 provider 回调串行到本 STA 线程（文档契约）。
// 与后续 OleInitialize / CoInitializeEx 兼容（返回 S_FALSE 视为成功）。
int32_t cairn_com_init(void) {
  HRESULT hr = CoInitializeEx(NULL, COINIT_APARTMENTTHREADED);
  return (hr == S_OK || hr == S_FALSE || hr == RPC_E_CHANGED_MODE) ? 1 : 0;
}

// 读取整个文件（二进制原样返回，UTF-8 字节交给 MoonBit 侧解码）。
void *cairn_read_file(const char *path, int32_t *ok) {
  if (ok) *ok = 0;
  wchar_t *wpath = cairn_wide(path);
  if (wpath == NULL) return cairn_bytes("", 0);
  HANDLE h = CreateFileW(wpath, GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE,
                         NULL, OPEN_EXISTING, FILE_ATTRIBUTE_NORMAL, NULL);
  if (h == INVALID_HANDLE_VALUE) {
    DWORD err = GetLastError();
    free(wpath);
    (void)err;
    return cairn_bytes("", 0);
  }
  LARGE_INTEGER sz;
  if (!GetFileSizeEx(h, &sz) || sz.QuadPart < 0 || sz.QuadPart > 512LL * 1024 * 1024) {
    CloseHandle(h);
    free(wpath);
    return cairn_bytes("", 0);
  }
  int len = (int)sz.QuadPart;
  char *buf = (char *)malloc((size_t)len + 1);
  if (buf == NULL) {
    CloseHandle(h);
    free(wpath);
    return cairn_bytes("", 0);
  }
  DWORD total = 0;
  while (total < (DWORD)len) {
    DWORD got = 0;
    if (!ReadFile(h, buf + total, (DWORD)len - total, &got, NULL) || got == 0) break;
    total += got;
  }
  CloseHandle(h);
  free(wpath);
  if (total != (DWORD)len) {
    free(buf);
    return cairn_bytes("", 0);
  }
  void *out = cairn_bytes(buf, len);
  free(buf);
  if (ok) *ok = 1;
  return out;
}

// 原子写文本：先写 "<path>.cairn-tmp-<pid>"，再 MoveFileExW 替换目标。
// 返回 0 成功；非 0 失败（ok 置 0，原文件保持不变）。
int32_t cairn_write_file_atomic(const char *path, const char *data, int32_t len, int32_t *ok) {
  if (ok) *ok = 0;
  wchar_t *wpath = cairn_wide(path);
  if (wpath == NULL) return 1;
  size_t wlen = wcslen(wpath);
  wchar_t *wtmp = (wchar_t *)malloc(sizeof(wchar_t) * (wlen + 64));
  if (wtmp == NULL) {
    free(wpath);
    return 1;
  }
  swprintf(wtmp, wlen + 63, L"%ls.cairn-tmp-%lu", wpath, (unsigned long)GetCurrentProcessId());
  HANDLE h = CreateFileW(wtmp, GENERIC_WRITE, 0, NULL, CREATE_ALWAYS,
                         FILE_ATTRIBUTE_NORMAL, NULL);
  if (h == INVALID_HANDLE_VALUE) {
    free(wpath);
    free(wtmp);
    return 1;
  }
  DWORD written = 0;
  BOOL wok = TRUE;
  if (len > 0) {
    wok = WriteFile(h, data, (DWORD)len, &written, NULL);
  }
  if (wok) {
    wok = FlushFileBuffers(h);
  }
  CloseHandle(h);
  if (!wok || written != (DWORD)len) {
    DeleteFileW(wtmp);
    free(wpath);
    free(wtmp);
    return 1;
  }
  if (!MoveFileExW(wtmp, wpath, MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH)) {
    DeleteFileW(wtmp);
    free(wpath);
    free(wtmp);
    return 1;
  }
  free(wpath);
  free(wtmp);
  if (ok) *ok = 1;
  return 0;
}

// ---- 异步子进程池（最多 32 个槽；主循环 poll 退出）----
#define CAIRN_MAX_PROCS 32
typedef struct {
  HANDLE hproc;
  int active;
} CairnProc;
static CairnProc g_procs[CAIRN_MAX_PROCS];

// 启动子进程：exe 与 args 都以 UTF-8 传入；stdout/stderr 合并写入 out_path。
// 返回 >0 槽号；0 失败。
int64_t cairn_proc_spawn(const char *exe, const char *args, const char *out_path) {
  int slot = -1;
  for (int i = 1; i < CAIRN_MAX_PROCS; i++) {
    if (!g_procs[i].active) {
      slot = i;
      break;
    }
  }
  if (slot < 0) return 0;
  wchar_t *wexe = cairn_wide(exe);
  wchar_t *wargs = cairn_wide(args ? args : "");
  wchar_t *wout = cairn_wide(out_path);
  if (wexe == NULL || wargs == NULL || wout == NULL) {
    free(wexe);
    free(wargs);
    free(wout);
    return 0;
  }
  size_t need = wcslen(wexe) + wcslen(wargs) + 8;
  wchar_t *cmd = (wchar_t *)malloc(sizeof(wchar_t) * need);
  if (cmd == NULL) {
    free(wexe);
    free(wargs);
    free(wout);
    return 0;
  }
  cmd[0] = 0;
  wcscat(cmd, L"\"");
  wcscat(cmd, wexe);
  wcscat(cmd, L"\" ");
  wcscat(cmd, wargs);
  SECURITY_ATTRIBUTES sa;
  ZeroMemory(&sa, sizeof(sa));
  sa.nLength = sizeof(sa);
  sa.bInheritHandle = TRUE;
  HANDLE hout = CreateFileW(wout, GENERIC_WRITE, FILE_SHARE_READ | FILE_SHARE_WRITE,
                            &sa, CREATE_ALWAYS, FILE_ATTRIBUTE_NORMAL, NULL);
  if (hout == INVALID_HANDLE_VALUE) {
    free(wexe);
    free(wargs);
    free(wout);
    free(cmd);
    return 0;
  }
  HANDLE hnul = CreateFileW(L"NUL", GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE,
                            &sa, OPEN_EXISTING, FILE_ATTRIBUTE_NORMAL, NULL);
  STARTUPINFOW si;
  ZeroMemory(&si, sizeof(si));
  si.cb = sizeof(si);
  si.dwFlags = STARTF_USESTDHANDLES | STARTF_USESHOWWINDOW;
  si.wShowWindow = SW_HIDE;
  si.hStdInput = hnul;
  si.hStdOutput = hout;
  si.hStdError = hout;
  PROCESS_INFORMATION pi;
  ZeroMemory(&pi, sizeof(pi));
  BOOL ok = CreateProcessW(wexe, cmd, NULL, NULL, TRUE,
                           CREATE_NO_WINDOW, NULL, NULL, &si, &pi);
  CloseHandle(hout);
  if (hnul != INVALID_HANDLE_VALUE) CloseHandle(hnul);
  free(wexe);
  free(wargs);
  free(wout);
  free(cmd);
  if (!ok) return 0;
  CloseHandle(pi.hThread);
  g_procs[slot].hproc = pi.hProcess;
  g_procs[slot].active = 1;
  return (int64_t)slot;
}

// poll：0 仍在运行；1 已退出（exit_code 写入）；-1 无效槽。
int32_t cairn_proc_poll(int64_t id, int32_t *exit_code) {
  if (id <= 0 || id >= CAIRN_MAX_PROCS) return -1;
  if (!g_procs[id].active) return -1;
  DWORD code = 0;
  DWORD w = WaitForSingleObject(g_procs[id].hproc, 0);
  if (w == WAIT_TIMEOUT) return 0;
  if (!GetExitCodeProcess(g_procs[id].hproc, &code)) code = 1;
  CloseHandle(g_procs[id].hproc);
  g_procs[id].active = 0;
  if (exit_code) *exit_code = (int32_t)code;
  return 1;
}

int32_t cairn_proc_cancel(int64_t id) {
  if (id <= 0 || id >= CAIRN_MAX_PROCS) return 0;
  if (!g_procs[id].active) return 0;
  TerminateProcess(g_procs[id].hproc, 99);
  WaitForSingleObject(g_procs[id].hproc, 2000);
  CloseHandle(g_procs[id].hproc);
  g_procs[id].active = 0;
  return 1;
}

// ---- 窗口截图：PrintWindow 抓像素 + 自带最小 PNG 编码（zlib 存储块）----
static uint32_t cairn_crc32(const unsigned char *data, size_t len, uint32_t crc) {
  static uint32_t table[256];
  static int table_ready = 0;
  if (!table_ready) {
    for (uint32_t i = 0; i < 256; i++) {
      uint32_t c = i;
      for (int k = 0; k < 8; k++) {
        c = (c & 1) ? (0xEDB88320u ^ (c >> 1)) : (c >> 1);
      }
      table[i] = c;
    }
    table_ready = 1;
  }
  uint32_t c = crc ^ 0xFFFFFFFFu;
  for (size_t i = 0; i < len; i++) {
    c = table[(c ^ data[i]) & 0xFFu] ^ (c >> 8);
  }
  return c ^ 0xFFFFFFFFu;
}

static void cairn_put_be32(unsigned char *p, uint32_t v) {
  p[0] = (unsigned char)((v >> 24) & 0xFF);
  p[1] = (unsigned char)((v >> 16) & 0xFF);
  p[2] = (unsigned char)((v >> 8) & 0xFF);
  p[3] = (unsigned char)(v & 0xFF);
}

static int cairn_png_chunk(FILE *f, const char *type, const unsigned char *data, size_t len) {
  unsigned char hdr[4];
  cairn_put_be32(hdr, (uint32_t)len);
  if (fwrite(hdr, 1, 4, f) != 4) return 0;
  if (fwrite(type, 1, 4, f) != 4) return 0;
  if (len > 0 && fwrite(data, 1, len, f) != len) return 0;
  uint32_t crc = cairn_crc32((const unsigned char *)type, 4, 0);
  crc = cairn_crc32(data, len, crc);
  unsigned char cb[4];
  cairn_put_be32(cb, crc);
  return fwrite(cb, 1, 4, f) == 4;
}

static int cairn_write_png_rgba(const char *path, const unsigned char *rgba, int w, int h) {
  size_t stride = (size_t)w * 4 + 1;
  size_t raw_len = stride * (size_t)h;
  unsigned char *raw = (unsigned char *)malloc(raw_len);
  if (raw == NULL) return 0;
  for (int y = 0; y < h; y++) {
    raw[(size_t)y * stride] = 0;
    memcpy(raw + (size_t)y * stride + 1, rgba + (size_t)y * (size_t)w * 4, (size_t)w * 4);
  }
  size_t max_blocks = raw_len / 65535 + 2;
  size_t idat_len = 2 + raw_len + max_blocks * 5 + 4;
  unsigned char *idat = (unsigned char *)malloc(idat_len);
  if (idat == NULL) {
    free(raw);
    return 0;
  }
  size_t at = 0;
  idat[at++] = 0x78;
  idat[at++] = 0x01;
  size_t off = 0;
  while (off < raw_len) {
    size_t chunk = raw_len - off;
    if (chunk > 65535) chunk = 65535;
    int final = (off + chunk >= raw_len);
    idat[at++] = (unsigned char)(final ? 1 : 0);
    idat[at++] = (unsigned char)(chunk & 0xFF);
    idat[at++] = (unsigned char)((chunk >> 8) & 0xFF);
    idat[at++] = (unsigned char)((~chunk) & 0xFF);
    idat[at++] = (unsigned char)(((~chunk) >> 8) & 0xFF);
    memcpy(idat + at, raw + off, chunk);
    at += chunk;
    off += chunk;
  }
  uint32_t a = 1, b = 0;
  for (size_t i = 0; i < raw_len; i++) {
    a = (a + raw[i]) % 65521u;
    b = (b + a) % 65521u;
  }
  uint32_t adler = (b << 16) | a;
  cairn_put_be32(idat + at, adler);
  at += 4;
  FILE *f = fopen(path, "wb");
  if (f == NULL) {
    free(idat);
    free(raw);
    return 0;
  }
  static const unsigned char sig[8] = {137, 80, 78, 71, 13, 10, 26, 10};
  int ok = fwrite(sig, 1, 8, f) == 8;
  unsigned char ihdr[13];
  cairn_put_be32(ihdr, (uint32_t)w);
  cairn_put_be32(ihdr + 4, (uint32_t)h);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  if (ok) ok = cairn_png_chunk(f, "IHDR", ihdr, 13);
  if (ok) ok = cairn_png_chunk(f, "IDAT", idat, at);
  if (ok) ok = cairn_png_chunk(f, "IEND", NULL, 0);
  fclose(f);
  free(idat);
  free(raw);
  return ok;
}

int32_t cairn_window_dpi(int64_t hwnd_val) {
  HWND hwnd = (HWND)hwnd_val;
  if (hwnd == NULL) return 0;
  typedef UINT(WINAPI * CairnGetDpiForWindow)(HWND);
  HMODULE u32 = LoadLibraryW(L"user32.dll");
  if (u32 != NULL) {
    CairnGetDpiForWindow fn = (CairnGetDpiForWindow)GetProcAddress(u32, "GetDpiForWindow");
    if (fn != NULL) {
      UINT dpi = fn(hwnd);
      FreeLibrary(u32);
      if (dpi > 0) return (int32_t)dpi;
    } else {
      FreeLibrary(u32);
    }
  }
  HDC dc = GetDC(hwnd);
  if (dc == NULL) return 0;
  int dpi = GetDeviceCaps(dc, LOGPIXELSX);
  ReleaseDC(hwnd, dc);
  return (int32_t)dpi;
}

int32_t cairn_capture_window(int64_t hwnd_val, const char *path) {
  HWND hwnd = (HWND)hwnd_val;
  if (hwnd == NULL || !IsWindow(hwnd)) return 0;
  RECT rc;
  if (!GetWindowRect(hwnd, &rc)) return 0;
  int w = rc.right - rc.left;
  int h = rc.bottom - rc.top;
  if (w <= 0 || h <= 0 || w > 8192 || h > 8192) return 0;
  HDC hdc_win = GetWindowDC(hwnd);
  if (hdc_win == NULL) return 0;
  HDC hdc_mem = CreateCompatibleDC(hdc_win);
  BITMAPINFO bi;
  ZeroMemory(&bi, sizeof(bi));
  bi.bmiHeader.biSize = sizeof(BITMAPINFOHEADER);
  bi.bmiHeader.biWidth = w;
  bi.bmiHeader.biHeight = -h;
  bi.bmiHeader.biPlanes = 1;
  bi.bmiHeader.biBitCount = 32;
  bi.bmiHeader.biCompression = BI_RGB;
  void *bits = NULL;
  HBITMAP hbm = CreateDIBSection(hdc_win, &bi, DIB_RGB_COLORS, &bits, NULL, 0);
  if (hbm == NULL || bits == NULL) {
    DeleteDC(hdc_mem);
    ReleaseDC(hwnd, hdc_win);
    return 0;
  }
  HGDIOBJ old = SelectObject(hdc_mem, hbm);
  BOOL painted = PrintWindow(hwnd, hdc_mem, 2);
  if (!painted) painted = PrintWindow(hwnd, hdc_mem, 0);
  if (!painted) painted = BitBlt(hdc_mem, 0, 0, w, h, hdc_win, 0, 0, SRCCOPY);
  int ok = 0;
  if (painted && bits != NULL) {
    unsigned char *rgba = (unsigned char *)malloc((size_t)w * (size_t)h * 4);
    if (rgba != NULL) {
      const unsigned char *src = (const unsigned char *)bits;
      for (int y = 0; y < h; y++) {
        for (int x = 0; x < w; x++) {
          size_t i = ((size_t)y * (size_t)w + (size_t)x) * 4;
          rgba[i + 0] = src[i + 2];
          rgba[i + 1] = src[i + 1];
          rgba[i + 2] = src[i + 0];
          rgba[i + 3] = 255;
        }
      }
      ok = cairn_write_png_rgba(path, rgba, w, h);
      free(rgba);
    }
  }
  SelectObject(hdc_mem, old);
  DeleteObject(hbm);
  DeleteDC(hdc_mem);
  ReleaseDC(hwnd, hdc_win);
  return ok ? 1 : 0;
}

#else

int32_t cairn_com_init(void) { return 0; }

void *cairn_read_file(const char *path, int32_t *ok) {
  (void)path;
  if (ok) *ok = 0;
  return NULL;
}
int32_t cairn_write_file_atomic(const char *path, const char *data, int32_t len, int32_t *ok) {
  (void)path; (void)data; (void)len;
  if (ok) *ok = 0;
  return 1;
}
int64_t cairn_proc_spawn(const char *exe, const char *args, const char *out_path) {
  (void)exe; (void)args; (void)out_path;
  return 0;
}
int32_t cairn_proc_poll(int64_t id, int32_t *exit_code) {
  (void)id; (void)exit_code;
  return -1;
}
int32_t cairn_proc_cancel(int64_t id) {
  (void)id;
  return 0;
}
int32_t cairn_capture_window(int64_t hwnd_val, const char *path) {
  (void)hwnd_val;
  (void)path;
  return 0;
}
int32_t cairn_window_dpi(int64_t hwnd_val) {
  (void)hwnd_val;
  return 0;
}

#endif
