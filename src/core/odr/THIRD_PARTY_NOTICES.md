# Third-party notices

MoonODR 0.1 contains no third-party source text. It is a MoonBit translation
of a documented subset of ODRPACK95 v3.5.1, plus newly written MoonBit code
(MIT, see `LICENSE`). This file records the provenance and licensing of the
upstream works that were studied and translated, as required by the task
specification.

## 1. ODRPACK95 (modernized Fortran) — reference for the translation

- Source: https://github.com/HugoMVale/odrpack95
- Fixed version: tag `v3.5.1`, commit
  `68dbeffff4275bd7b9053c504a7d53bf4f9a5cb9` (2026-12-20)
- License of the modernization work: MIT, Copyright (c) 2024, Hugo Vale
  (file `LICENSE` in that repository).
- The project states (README "Licence" section):
  - The original ODRPACK95 code is public domain
    (https://github.com/scipy/scipy/issues/7107#issuecomment-307378785).
  - Modifications introduced in the project are covered by the MIT license.
- Files consulted for MoonODR 0.1: `src/odrpack.f90`, `src/odrpack_core.f90`,
  `src/odrpack_kinds.f90`, `src/odrpack_reports.f90`,
  `src/blas_interfaces.f90`, `src/linpack.f`, `test/*.f90`, `example/*.f90`.
  File headers were checked at translation time; no additional embedded
  copyright statements apply beyond those recorded here.

## 2. Original ODRPACK — public domain

The original ODRPACK (Boggs, Byrd, Rogers, Schnabel; NIST/Odetics 1989-1992)
is public domain. The mathematical method (explicit/implicit orthogonal
distance regression with trust-region Levenberg-Marquardt steps and structured
per-point corrections) and many stopping conventions trace back to it.
Reference: NISTIR 4834, https://doi.org/10.6028/NIST.IR.4834.

## 3. LINPACK routines inside odrpack95 `src/linpack.f`

`linpack.f` in ODRPACK95 v3.5.1 contains LINPACK-derived routines (e.g. DCHEX
by G. W. Stewart; DQRDC/DQRSL lineage by Dongarra et al.) carrying the LINPACK
prologue banners. LINPACK was distributed freely by Argonne National
Laboratory / University of Tennessee; the copies inside ODRPACK95 are treated
as part of that project's public-domain/ MIT lineage as described above.
MoonODR's `src/core` QR with column pivoting is a documented translation of
the algorithm conventions used there (DQRDC with pivoting, DQRSL subset).

## 4. Reference BLAS routines in odrpack95 `external/blas` — modified BSD

The routines in odrpack95 `external/blas` (dasum, daxpy, dcopy, ddot, dnrm2,
drot, drotg, dscal, dswap) are taken from the Reference BLAS
(https://www.netlib.org/lapack/) and are distributed there under the following
license, which applies to that directory only (quote from the upstream
`external/LICENSE`):

    Copyright (c) 1992-2022 The University of Tennessee and The
                            University of Tennessee Research Foundation.
                            All rights reserved.
    Copyright (c) 2000-2022 The University of California Berkeley.
                            All rights reserved.
    Copyright (c) 2006-2022 The University of Colorado Denver.
                            All rights reserved.

    Redistribution and use in source and binary forms, with or without
    modification, are permitted provided that the following conditions are
    met:
    - Redistributions of source code must retain the above copyright notice,
      this list of conditions and the following disclaimer.
    - Redistributions in binary form must reproduce the above copyright
      notice, this list of conditions and the following disclaimer listed in
      this license in the documentation and/or other materials provided with
      the distribution.
    - Neither the name of the copyright holders nor the names of its
      contributors may be used to endorse or promote products derived from
      this software without specific prior written permission.

    THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS
    IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO,
    THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR
    PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDERS OR
    CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL,
    EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO,
    PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR
    PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF
    LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING
    NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
    SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.

MoonODR translates the algorithms of the subset it needs (stable norm,
Givens rotations, basic vector kernels) into new MoonBit code and does not
redistribute the Fortran text; the numerical conventions preserved from
these routines are documented per-function in `docs/PORTING.md`.

## 5. odrpack Python binding — development-time reference only

- Source: https://github.com/HugoMVale/odrpack-python, tag `v0.10.0`
- License: MIT (see that repository)
- Used during development ONLY to generate frozen reference outputs
  (`reference/`, `fixtures/`); its subproject wrap pins
  `odrpack95 revision = v3.5.1`, i.e. the same version translated here.
  Nothing from the binding is included in or required by the published
  MoonBit library.

## 6. MoonBit toolchain

The MoonBit compiler/build tool (`moon` 0.1.20261218) is used as a development
tool; MoonBit core library interfaces consulted via their generated `.mbti`
files. No MoonBit runtime source is redistributed by this repository.
