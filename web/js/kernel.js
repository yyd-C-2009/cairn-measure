(() => {
  var $reinterpret_view = new DataView(new ArrayBuffer(8));
  function $i64_reinterpret_f64(a) {
    $reinterpret_view.setBigUint64(0, BigInt.asUintN(64, a), false);
    return $reinterpret_view.getFloat64(0, false);
  }
  function _M0TPC28internal7strconv9FloatInfo(param0, param1, param2) {
    this.mantissa_bits = param0;
    this.exponent_bits = param1;
    this.bias = param2;
  }
  function _M0DTPC14json4Json4Null() {}
  _M0DTPC14json4Json4Null.prototype.$tag = 0;
  var _M0DTPC14json4Json4Null__ = new _M0DTPC14json4Json4Null();
  function _M0DTPC14json4Json4True() {}
  _M0DTPC14json4Json4True.prototype.$tag = 1;
  var _M0DTPC14json4Json4True__ = new _M0DTPC14json4Json4True();
  function _M0DTPC14json4Json5False() {}
  _M0DTPC14json4Json5False.prototype.$tag = 2;
  var _M0DTPC14json4Json5False__ = new _M0DTPC14json4Json5False();
  function _M0DTPC14json4Json6Number(param0, param1) {
    this._0 = param0;
    this._1 = param1;
  }
  _M0DTPC14json4Json6Number.prototype.$tag = 3;
  function _M0DTPC14json4Json6String(param0) {
    this._0 = param0;
  }
  _M0DTPC14json4Json6String.prototype.$tag = 4;
  function _M0DTPC14json4Json5Array(param0) {
    this._0 = param0;
  }
  _M0DTPC14json4Json5Array.prototype.$tag = 5;
  function _M0DTPC14json4Json6Object(param0) {
    this._0 = param0;
  }
  _M0DTPC14json4Json6Object.prototype.$tag = 6;
  function _M0TPB5ArrayGsE(param0, param1) {
    this.buf = param0;
    this.len = param1;
  }
  function _M0TPB5ArrayGUsdsEE(param0, param1) {
    this.buf = param0;
    this.len = param1;
  }
  function _M0TPB5ArrayGdE(param0, param1) {
    this.buf = param0;
    this.len = param1;
  }
  function _M0TPC16string10StringView(param0, param1, param2) {
    this.str = param0;
    this.start = param1;
    this.end = param2;
  }
  function _M0DTPC16option6OptionGdE4None() {}
  _M0DTPC16option6OptionGdE4None.prototype.$tag = 0;
  var _M0DTPC16option6OptionGdE4None__ = new _M0DTPC16option6OptionGdE4None();
  function _M0DTPC16option6OptionGdE4Some(param0) {
    this._0 = param0;
  }
  _M0DTPC16option6OptionGdE4Some.prototype.$tag = 1;
  function _M0DTPB6ResultGdsE3Err(param0) {
    this._0 = param0;
  }
  _M0DTPB6ResultGdsE3Err.prototype.$tag = 0;
  function _M0DTPB6ResultGdsE2Ok(param0) {
    this._0 = param0;
  }
  _M0DTPB6ResultGdsE2Ok.prototype.$tag = 1;
  function _M0DTPB6ResultGRPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core9CellInputEsE3Err(param0) {
    this._0 = param0;
  }
  _M0DTPB6ResultGRPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core9CellInputEsE3Err.prototype.$tag = 0;
  function _M0DTPB6ResultGRPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core9CellInputEsE2Ok(param0) {
    this._0 = param0;
  }
  _M0DTPB6ResultGRPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core9CellInputEsE2Ok.prototype.$tag = 1;
  function _M0DTPB6ResultGiRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(param0) {
    this._0 = param0;
  }
  _M0DTPB6ResultGiRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err.prototype.$tag = 0;
  function _M0DTPB6ResultGiRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(param0) {
    this._0 = param0;
  }
  _M0DTPB6ResultGiRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok.prototype.$tag = 1;
  function _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasuresE3Err(param0) {
    this._0 = param0;
  }
  _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasuresE3Err.prototype.$tag = 0;
  function _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasuresE2Ok(param0) {
    this._0 = param0;
  }
  _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasuresE2Ok.prototype.$tag = 1;
  function _M0DTPB6ResultGRPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core8UnitAtomEsE3Err(param0) {
    this._0 = param0;
  }
  _M0DTPB6ResultGRPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core8UnitAtomEsE3Err.prototype.$tag = 0;
  function _M0DTPB6ResultGRPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core8UnitAtomEsE2Ok(param0) {
    this._0 = param0;
  }
  _M0DTPB6ResultGRPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core8UnitAtomEsE2Ok.prototype.$tag = 1;
  function _M0DTPB6ResultGRPB5ArrayGdEsE3Err(param0) {
    this._0 = param0;
  }
  _M0DTPB6ResultGRPB5ArrayGdEsE3Err.prototype.$tag = 0;
  function _M0DTPB6ResultGRPB5ArrayGdEsE2Ok(param0) {
    this._0 = param0;
  }
  _M0DTPB6ResultGRPB5ArrayGdEsE2Ok.prototype.$tag = 1;
  function _M0DTP410yangyiding15cairn_2dmeasure3src4core11SolveResult2SR(param0) {
    this._0 = param0;
  }
  _M0DTP410yangyiding15cairn_2dmeasure3src4core11SolveResult2SR.prototype.$tag = 0;
  function _M0DTP410yangyiding15cairn_2dmeasure3src4core11SolveResult10SRIdentity() {}
  _M0DTP410yangyiding15cairn_2dmeasure3src4core11SolveResult10SRIdentity.prototype.$tag = 1;
  var _M0DTP410yangyiding15cairn_2dmeasure3src4core11SolveResult10SRIdentity__ = new _M0DTP410yangyiding15cairn_2dmeasure3src4core11SolveResult10SRIdentity();
  function _M0DTP410yangyiding15cairn_2dmeasure3src4core11SolveResult6SRFail(param0) {
    this._0 = param0;
  }
  _M0DTP410yangyiding15cairn_2dmeasure3src4core11SolveResult6SRFail.prototype.$tag = 2;
  function _M0DTPB6ResultGlsE3Err(param0) {
    this._0 = param0;
  }
  _M0DTPB6ResultGlsE3Err.prototype.$tag = 0;
  function _M0DTPB6ResultGlsE2Ok(param0) {
    this._0 = param0;
  }
  _M0DTPB6ResultGlsE2Ok.prototype.$tag = 1;
  function _M0DTP410yangyiding15cairn_2dmeasure3src4core5Value4VInt(param0) {
    this._0 = param0;
  }
  _M0DTP410yangyiding15cairn_2dmeasure3src4core5Value4VInt.prototype.$tag = 0;
  function _M0DTP410yangyiding15cairn_2dmeasure3src4core5Value5VReal(param0) {
    this._0 = param0;
  }
  _M0DTP410yangyiding15cairn_2dmeasure3src4core5Value5VReal.prototype.$tag = 1;
  function _M0DTP410yangyiding15cairn_2dmeasure3src4core5Value8VMeasure(param0) {
    this._0 = param0;
  }
  _M0DTP410yangyiding15cairn_2dmeasure3src4core5Value8VMeasure.prototype.$tag = 2;
  function _M0DTP410yangyiding15cairn_2dmeasure3src4core5Value4VSeq(param0) {
    this._0 = param0;
  }
  _M0DTP410yangyiding15cairn_2dmeasure3src4core5Value4VSeq.prototype.$tag = 3;
  function _M0DTP410yangyiding15cairn_2dmeasure3src4core5Value8VFormula(param0) {
    this._0 = param0;
  }
  _M0DTP410yangyiding15cairn_2dmeasure3src4core5Value8VFormula.prototype.$tag = 4;
  function _M0DTPB6ResultGsRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(param0) {
    this._0 = param0;
  }
  _M0DTPB6ResultGsRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err.prototype.$tag = 0;
  function _M0DTPB6ResultGsRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(param0) {
    this._0 = param0;
  }
  _M0DTPB6ResultGsRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok.prototype.$tag = 1;
  function $oob() {
    throw new Error("Index out of bounds");
  }
  class $PanicError extends Error {}
  function $panic(message) {
    throw new $PanicError(message);
  }
  function _M0TPB13StringBuilder(param0) {
    this.val = param0;
  }
  var _M0FPB12random__seed = () => {
    const cryptoObj = globalThis.crypto;
    if (cryptoObj != null && typeof cryptoObj.getRandomValues === "function") {
      try {
        const array = new Uint32Array(1);
        cryptoObj.getRandomValues(array);
        return array[0] | 0; // Convert to signed 32
      } catch (_) {
        // The host refuses Web Crypto here, e.g. Workers at module load
      }
    }
    return Math.floor(Math.random() * 0x100000000) | 0; // Fallback to Math.random
  };
  var _M0FPB19int__to__string__js = (x, radix) => {
    return x.toString(radix);
  };
  var _M0FPB21int64__to__string__js = (num, radix) => BigInt.asIntN(64, num).toString(radix);
  function _M0TPB4IterGUsRPC14json4JsonEE(param0, param1) {
    this.f = param0;
    this.size_hint = param1;
  }
  function $make_array_len_and_init(a, b) {
    const arr = new Array(a);
    arr.fill(b);
    return arr;
  }
  function _M0TPB9ArrayViewGkE(param0, param1, param2) {
    this.buf = param0;
    this.start = param1;
    this.end = param2;
  }
  function $makebytes(a, b) {
    const arr = new Uint8Array(a);
    if (b !== 0) {
      arr.fill(b);
    }
    return arr;
  }
  var _M0FPB13js__index__of = (s, start, end, p) => {
    if (end - start < p.length) return -1;
    if (end === s.length) return s.indexOf(p, start);
    const i = s.substring(start, end).indexOf(p);
    return i < 0 ? i : start + i;
  };
  var _M0FPB13js__substring = (s, start, end) => start === 0 && end === s.length ? s : s.substring(start, end);
  var _M0FPB22js__code__unit__string = (c) => String.fromCharCode(c);
  function _M0TPB5ArrayGcE(param0, param1) {
    this.buf = param0;
    this.len = param1;
  }
  function _M0TPB5ArrayGUsdEE(param0, param1) {
    this.buf = param0;
    this.len = param1;
  }
  function $compare_int(a, b) {
    return (a >= b) - (a <= b);
  }
  function _M0TPB5ArrayGlE(param0, param1) {
    this.buf = param0;
    this.len = param1;
  }
  function _M0TPB5ArrayGRPC16bigint6BigIntE(param0, param1) {
    this.buf = param0;
    this.len = param1;
  }
  function _M0TPB5ArrayGiE(param0, param1) {
    this.buf = param0;
    this.len = param1;
  }
  function _M0TPB3MapGsRPC14json4JsonE(param0, param1, param2, param3, param4, param5, param6) {
    this.entries = param0;
    this.size = param1;
    this.capacity = param2;
    this.capacity_mask = param3;
    this.grow_at = param4;
    this.head = param5;
    this.tail = param6;
  }
  function _M0TPB3MapGsdE(param0, param1, param2, param3, param4, param5, param6) {
    this.entries = param0;
    this.size = param1;
    this.capacity = param2;
    this.capacity_mask = param3;
    this.grow_at = param4;
    this.head = param5;
    this.tail = param6;
  }
  function _M0TPB5EntryGsRPC14json4JsonE(param0, param1, param2, param3, param4, param5) {
    this.prev = param0;
    this.next = param1;
    this.psl = param2;
    this.hash = param3;
    this.key = param4;
    this.value = param5;
  }
  function _M0TPB5EntryGsdE(param0, param1, param2, param3, param4, param5) {
    this.prev = param0;
    this.next = param1;
    this.psl = param2;
    this.hash = param3;
    this.key = param4;
    this.value = param5;
  }
  function _M0TPB5EntryGsRP410yangyiding15cairn_2dmeasure3src4core10FormulaDefE(param0, param1, param2, param3, param4, param5) {
    this.prev = param0;
    this.next = param1;
    this.psl = param2;
    this.hash = param3;
    this.key = param4;
    this.value = param5;
  }
  function _M0TPB5EntryGsRPB5ArrayGdEE(param0, param1, param2, param3, param4, param5) {
    this.prev = param0;
    this.next = param1;
    this.psl = param2;
    this.hash = param3;
    this.key = param4;
    this.value = param5;
  }
  function _M0TPB5EntryGsRP410yangyiding15cairn_2dmeasure3src4core5ValueE(param0, param1, param2, param3, param4, param5) {
    this.prev = param0;
    this.next = param1;
    this.psl = param2;
    this.hash = param3;
    this.key = param4;
    this.value = param5;
  }
  function _M0TPB8MutLocalGORPB5EntryGsRPC14json4JsonEE(param0) {
    this.val = param0;
  }
  function _M0TPB8MutLocalGiE(param0) {
    this.val = param0;
  }
  function _M0TPB8MutLocalGORPB5EntryGsdEE(param0) {
    this.val = param0;
  }
  function _M0TPB12MutArrayViewGUisEE(param0, param1, param2) {
    this.buf = param0;
    this.start = param1;
    this.end = param2;
  }
  function _M0TPB12MutArrayViewGdE(param0, param1, param2) {
    this.buf = param0;
    this.start = param1;
    this.end = param2;
  }
  function _M0TPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core8UnitAtomE(param0, param1) {
    this.buf = param0;
    this.len = param1;
  }
  function _M0TPB9ArrayViewGsE(param0, param1, param2) {
    this.buf = param0;
    this.start = param1;
    this.end = param2;
  }
  function _M0DTPC16result6ResultGuRPB7FailureE3Err(param0) {
    this._0 = param0;
  }
  _M0DTPC16result6ResultGuRPB7FailureE3Err.prototype.$tag = 0;
  function _M0DTPC16result6ResultGuRPB7FailureE2Ok(param0) {
    this._0 = param0;
  }
  _M0DTPC16result6ResultGuRPB7FailureE2Ok.prototype.$tag = 1;
  function _M0DTPC15error5Error52moonbitlang_2fcore_2fjson_2eParseError_2eInvalidChar(param0, param1) {
    this._0 = param0;
    this._1 = param1;
  }
  _M0DTPC15error5Error52moonbitlang_2fcore_2fjson_2eParseError_2eInvalidChar.prototype.$tag = 6;
  function _M0DTPC15error5Error51moonbitlang_2fcore_2fjson_2eParseError_2eInvalidEof() {}
  _M0DTPC15error5Error51moonbitlang_2fcore_2fjson_2eParseError_2eInvalidEof.prototype.$tag = 5;
  var _M0DTPC15error5Error51moonbitlang_2fcore_2fjson_2eParseError_2eInvalidEof__ = new _M0DTPC15error5Error51moonbitlang_2fcore_2fjson_2eParseError_2eInvalidEof();
  function _M0DTPC15error5Error54moonbitlang_2fcore_2fjson_2eParseError_2eInvalidNumber(param0, param1) {
    this._0 = param0;
    this._1 = param1;
  }
  _M0DTPC15error5Error54moonbitlang_2fcore_2fjson_2eParseError_2eInvalidNumber.prototype.$tag = 4;
  function _M0DTPC15error5Error59moonbitlang_2fcore_2fjson_2eParseError_2eInvalidIdentEscape(param0) {
    this._0 = param0;
  }
  _M0DTPC15error5Error59moonbitlang_2fcore_2fjson_2eParseError_2eInvalidIdentEscape.prototype.$tag = 3;
  function _M0DTPC15error5Error53moonbitlang_2fcore_2fjson_2eParseError_2eDuplicateKey(param0, param1) {
    this._0 = param0;
    this._1 = param1;
  }
  _M0DTPC15error5Error53moonbitlang_2fcore_2fjson_2eParseError_2eDuplicateKey.prototype.$tag = 2;
  function _M0DTPC15error5Error59moonbitlang_2fcore_2fjson_2eParseError_2eDepthLimitExceeded() {}
  _M0DTPC15error5Error59moonbitlang_2fcore_2fjson_2eParseError_2eDepthLimitExceeded.prototype.$tag = 1;
  function _M0DTPC15error5Error48moonbitlang_2fcore_2fbuiltin_2eFailure_2eFailure(param0) {
    this._0 = param0;
  }
  _M0DTPC15error5Error48moonbitlang_2fcore_2fbuiltin_2eFailure_2eFailure.prototype.$tag = 0;
  function _M0DTPC16result6ResultGRPC16string10StringViewRPB7FailureE3Err(param0) {
    this._0 = param0;
  }
  _M0DTPC16result6ResultGRPC16string10StringViewRPB7FailureE3Err.prototype.$tag = 0;
  function _M0DTPC16result6ResultGRPC16string10StringViewRPB7FailureE2Ok(param0) {
    this._0 = param0;
  }
  _M0DTPC16result6ResultGRPC16string10StringViewRPB7FailureE2Ok.prototype.$tag = 1;
  function _M0DTPC16result6ResultGORPC28internal7strconv6NumberRPB7FailureE3Err(param0) {
    this._0 = param0;
  }
  _M0DTPC16result6ResultGORPC28internal7strconv6NumberRPB7FailureE3Err.prototype.$tag = 0;
  function _M0DTPC16result6ResultGORPC28internal7strconv6NumberRPB7FailureE2Ok(param0) {
    this._0 = param0;
  }
  _M0DTPC16result6ResultGORPC28internal7strconv6NumberRPB7FailureE2Ok.prototype.$tag = 1;
  function _M0DTPC16result6ResultGdRPB7FailureE3Err(param0) {
    this._0 = param0;
  }
  _M0DTPC16result6ResultGdRPB7FailureE3Err.prototype.$tag = 0;
  function _M0DTPC16result6ResultGdRPB7FailureE2Ok(param0) {
    this._0 = param0;
  }
  _M0DTPC16result6ResultGdRPB7FailureE2Ok.prototype.$tag = 1;
  function _M0DTPC16result6ResultGORPC28internal7strconv6NumberRPC15error5ErrorE3Err(param0) {
    this._0 = param0;
  }
  _M0DTPC16result6ResultGORPC28internal7strconv6NumberRPC15error5ErrorE3Err.prototype.$tag = 0;
  function _M0DTPC16result6ResultGORPC28internal7strconv6NumberRPC15error5ErrorE2Ok(param0) {
    this._0 = param0;
  }
  _M0DTPC16result6ResultGORPC28internal7strconv6NumberRPC15error5ErrorE2Ok.prototype.$tag = 1;
  function _M0TPC28internal7strconv6Number(param0, param1, param2, param3) {
    this.exponent = param0;
    this.mantissa = param1;
    this.negative = param2;
    this.many_digits = param3;
  }
  function _M0DTPC16result6ResultGdRPC15error5ErrorE3Err(param0) {
    this._0 = param0;
  }
  _M0DTPC16result6ResultGdRPC15error5ErrorE3Err.prototype.$tag = 0;
  function _M0DTPC16result6ResultGdRPC15error5ErrorE2Ok(param0) {
    this._0 = param0;
  }
  _M0DTPC16result6ResultGdRPC15error5ErrorE2Ok.prototype.$tag = 1;
  function $i64_clz(a) {
    a = BigInt.asUintN(64, a);
    if (a === 0n) return 64;
    const hi = Number(a >> 32n);
    if (hi !== 0) {
      return Math.clz32(hi);
    }
    return 32 + Math.clz32(Number(a & 0xffffffffn));
  }
  function _M0TPC28internal7strconv12EiselProduct(param0, param1) {
    this.lo = param0;
    this.hi = param1;
  }
  function _M0TPC28internal7strconv7Decimal(param0, param1, param2, param3, param4, param5) {
    this.digits = param0;
    this.digits_num = param1;
    this.decimal_point = param2;
    this.negative = param3;
    this.truncated = param4;
    this.overflowed = param5;
  }
  function _M0DTPC16result6ResultGRPC28internal7strconv7DecimalRPC15error5ErrorE3Err(param0) {
    this._0 = param0;
  }
  _M0DTPC16result6ResultGRPC28internal7strconv7DecimalRPC15error5ErrorE3Err.prototype.$tag = 0;
  function _M0DTPC16result6ResultGRPC28internal7strconv7DecimalRPC15error5ErrorE2Ok(param0) {
    this._0 = param0;
  }
  _M0DTPC16result6ResultGRPC28internal7strconv7DecimalRPC15error5ErrorE2Ok.prototype.$tag = 1;
  function $f64_convert_i64_u(a) {
    return Number(a);
  }
  function _M0TPC14json8Position(param0, param1) {
    this.line = param0;
    this.column = param1;
  }
  function _M0DTPC16result6ResultGORPC14json4JsonRPC14json10ParseErrorE3Err(param0) {
    this._0 = param0;
  }
  _M0DTPC16result6ResultGORPC14json4JsonRPC14json10ParseErrorE3Err.prototype.$tag = 0;
  function _M0DTPC16result6ResultGORPC14json4JsonRPC14json10ParseErrorE2Ok(param0) {
    this._0 = param0;
  }
  _M0DTPC16result6ResultGORPC14json4JsonRPC14json10ParseErrorE2Ok.prototype.$tag = 1;
  function _M0DTPC16result6ResultGcRPC14json10ParseErrorE3Err(param0) {
    this._0 = param0;
  }
  _M0DTPC16result6ResultGcRPC14json10ParseErrorE3Err.prototype.$tag = 0;
  function _M0DTPC16result6ResultGcRPC14json10ParseErrorE2Ok(param0) {
    this._0 = param0;
  }
  _M0DTPC16result6ResultGcRPC14json10ParseErrorE2Ok.prototype.$tag = 1;
  function _M0DTPC16result6ResultGiRPC14json10ParseErrorE3Err(param0) {
    this._0 = param0;
  }
  _M0DTPC16result6ResultGiRPC14json10ParseErrorE3Err.prototype.$tag = 0;
  function _M0DTPC16result6ResultGiRPC14json10ParseErrorE2Ok(param0) {
    this._0 = param0;
  }
  _M0DTPC16result6ResultGiRPC14json10ParseErrorE2Ok.prototype.$tag = 1;
  function _M0DTPC16result6ResultGsRPC14json10ParseErrorE3Err(param0) {
    this._0 = param0;
  }
  _M0DTPC16result6ResultGsRPC14json10ParseErrorE3Err.prototype.$tag = 0;
  function _M0DTPC16result6ResultGsRPC14json10ParseErrorE2Ok(param0) {
    this._0 = param0;
  }
  _M0DTPC16result6ResultGsRPC14json10ParseErrorE2Ok.prototype.$tag = 1;
  function _M0DTPC16result6ResultGuRPC14json10ParseErrorE3Err(param0) {
    this._0 = param0;
  }
  _M0DTPC16result6ResultGuRPC14json10ParseErrorE3Err.prototype.$tag = 0;
  function _M0DTPC16result6ResultGuRPC14json10ParseErrorE2Ok(param0) {
    this._0 = param0;
  }
  _M0DTPC16result6ResultGuRPC14json10ParseErrorE2Ok.prototype.$tag = 1;
  function $f64_convert_i64(a) {
    return Number(BigInt.asIntN(64, a));
  }
  function _M0TPC14json11LexedNumber(param0, param1) {
    this.repr = param0;
    this.value = param1;
  }
  function _M0TPC14json14JsonNumberScan(param0, param1, param2, param3, param4) {
    this.negative = param0;
    this.is_integer = param1;
    this.mantissa = param2;
    this.exponent = param3;
    this.many_digits = param4;
  }
  function _M0TPC14json12ParseContext(param0, param1, param2, param3, param4) {
    this.offset = param0;
    this.input = param1;
    this.end_offset = param2;
    this.reject_duplicate_keys = param3;
    this.preserve_number_repr = param4;
  }
  function _M0DTPC16result6ResultGRPC14json4JsonRPC14json10ParseErrorE3Err(param0) {
    this._0 = param0;
  }
  _M0DTPC16result6ResultGRPC14json4JsonRPC14json10ParseErrorE3Err.prototype.$tag = 0;
  function _M0DTPC16result6ResultGRPC14json4JsonRPC14json10ParseErrorE2Ok(param0) {
    this._0 = param0;
  }
  _M0DTPC16result6ResultGRPC14json4JsonRPC14json10ParseErrorE2Ok.prototype.$tag = 1;
  function _M0TPB9ArrayViewGUsRPC14json4JsonEE(param0, param1, param2) {
    this.buf = param0;
    this.start = param1;
    this.end = param2;
  }
  function _M0TPB5ArrayGRPC14json4JsonE(param0, param1) {
    this.buf = param0;
    this.len = param1;
  }
  function _M0DTPC14json11ParserStack9Outermost() {}
  _M0DTPC14json11ParserStack9Outermost.prototype.$tag = 0;
  var _M0DTPC14json11ParserStack9Outermost__ = new _M0DTPC14json11ParserStack9Outermost();
  function _M0DTPC14json11ParserStack11InsideArray(param0, param1) {
    this._0 = param0;
    this._1 = param1;
  }
  _M0DTPC14json11ParserStack11InsideArray.prototype.$tag = 1;
  function _M0DTPC14json11ParserStack12InsideObject(param0, param1, param2) {
    this._0 = param0;
    this._1 = param1;
    this._2 = param2;
  }
  _M0DTPC14json11ParserStack12InsideObject.prototype.$tag = 2;
  function _M0TPB5ArrayGRPC14json10WriteFrameE(param0, param1) {
    this.buf = param0;
    this.len = param1;
  }
  function _M0DTPC14json10WriteFrame5Array(param0, param1) {
    this._0 = param0;
    this._1 = param1;
  }
  _M0DTPC14json10WriteFrame5Array.prototype.$tag = 0;
  function _M0DTPC14json10WriteFrame6Object(param0, param1) {
    this._0 = param0;
    this._1 = param1;
  }
  _M0DTPC14json10WriteFrame6Object.prototype.$tag = 1;
  var _M0MPC16bigint6BigInt9from__int = (x) => BigInt(x);
  var _M0MPC16bigint6BigInt11compare__js = (x, y) => x < y ? -1 : x > y ? 1 : 0;
  var _M0MPC16bigint6BigInt11from__int64 = (x) => BigInt.asIntN(64, x);
  var _M0MPC16bigint6BigInt8is__zero = (x) => x === 0n;
  var _M0MPC16bigint6BigInt12op__neg__ffi = (x) => -x;
  var _M0MPC16bigint6BigInt12op__add__ffi = (x, y) => x + y;
  var _M0MPC16bigint6BigInt12op__sub__ffi = (x, y) => x - y;
  var _M0MPC16bigint6BigInt12op__mul__ffi = (x, y) => x * y;
  var _M0MPC16bigint6BigInt12op__div__ffi = (x, y) => x / y;
  var _M0MPC16bigint6BigInt12op__mod__ffi = (x, y) => x % y;
  var _M0MPC16bigint6BigInt7js__shl = (x, y) => x << BigInt(y);
  var _M0MPC16bigint6BigInt7js__shr = (x, y) => x >> BigInt(y);
  var _M0MPC16bigint6BigInt8to__uint = (x) => Number(BigInt.asUintN(32, x)) | 0;
  var _M0MPC16bigint6BigInt11bit__length = (n) => {
    if (n >= 0) {
      return n === 0n ? 0 : n.toString(2).length;
    } else {
      const absN = -n;
      const absMinus1 = absN - 1n;
      return absMinus1 === 0n ? 0 : absMinus1.toString(2).length;
    }
  };
  var _M0MPC16bigint6BigInt3ctz = (n) => {
    if (n === 0n) return 0;
    let absN = n < 0n ? -n : n;
    let count = 0;
    while ((absN & 1n) === 0n) {
      absN >>= 1n;
      count++;
    }
    return count;
  };
  var _M0MPC16bigint6BigInt10equal__int = (x, y) => x === BigInt(y);
  var _M0MPC16bigint6BigInt12compare__int = (x, y) => { const v = BigInt(y); return x < v ? -1 : x > v ? 1 : 0; };
  var _M0FPC16bigint7is__neg = (x) => x < 0n;
  function _M0TPB5ArrayGUisEE(param0, param1) {
    this.buf = param0;
    this.len = param1;
  }
  function _M0DTPB6ResultGUlllEsE3Err(param0) {
    this._0 = param0;
  }
  _M0DTPB6ResultGUlllEsE3Err.prototype.$tag = 0;
  function _M0DTPB6ResultGUlllEsE2Ok(param0) {
    this._0 = param0;
  }
  _M0DTPB6ResultGUlllEsE2Ok.prototype.$tag = 1;
  function _M0DTPB6ResultGssE3Err(param0) {
    this._0 = param0;
  }
  _M0DTPB6ResultGssE3Err.prototype.$tag = 0;
  function _M0DTPB6ResultGssE2Ok(param0) {
    this._0 = param0;
  }
  _M0DTPB6ResultGssE2Ok.prototype.$tag = 1;
  function _M0TPB5ArrayGUsRPC14json4JsonEE(param0, param1) {
    this.buf = param0;
    this.len = param1;
  }
  function _M0TP410yangyiding15cairn_2dmeasure3src4core10Diagnostic(param0, param1, param2, param3, param4, param5, param6) {
    this.code = param0;
    this.cell = param1;
    this.line = param2;
    this.col_start = param3;
    this.col_end = param4;
    this.message = param5;
    this.hint = param6;
  }
  function _M0TPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE(param0, param1) {
    this.buf = param0;
    this.len = param1;
  }
  function _M0TP410yangyiding15cairn_2dmeasure3src4core8UnitAtom(param0, param1) {
    this.name = param0;
    this.power = param1;
  }
  function _M0TP410yangyiding15cairn_2dmeasure3src4core7Measure(param0, param1, param2, param3) {
    this.center_canonical = param0;
    this.sigma_canonical = param1;
    this.unit = param2;
    this.sources = param3;
  }
  function _M0TPB9ArrayViewGUsdEE(param0, param1, param2) {
    this.buf = param0;
    this.start = param1;
    this.end = param2;
  }
  function _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5TokenRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(param0) {
    this._0 = param0;
  }
  _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5TokenRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err.prototype.$tag = 0;
  function _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5TokenRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(param0) {
    this._0 = param0;
  }
  _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5TokenRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok.prototype.$tag = 1;
  function _M0TP410yangyiding15cairn_2dmeasure3src4core5Token(param0, param1, param2, param3, param4) {
    this.tok = param0;
    this.line = param1;
    this.col_start = param2;
    this.col_end = param3;
    this.gap = param4;
  }
  function _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok4TInt(param0, param1) {
    this._0 = param0;
    this._1 = param1;
  }
  _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok4TInt.prototype.$tag = 0;
  function _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok5TReal(param0, param1) {
    this._0 = param0;
    this._1 = param1;
  }
  _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok5TReal.prototype.$tag = 1;
  function _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok6TIdent(param0, param1) {
    this._0 = param0;
    this._1 = param1;
  }
  _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok6TIdent.prototype.$tag = 2;
  function _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok5TPlus() {}
  _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok5TPlus.prototype.$tag = 3;
  var _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok5TPlus__ = new _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok5TPlus();
  function _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok6TMinus() {}
  _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok6TMinus.prototype.$tag = 4;
  var _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok6TMinus__ = new _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok6TMinus();
  function _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok5TStar() {}
  _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok5TStar.prototype.$tag = 5;
  var _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok5TStar__ = new _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok5TStar();
  function _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok6TSlash() {}
  _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok6TSlash.prototype.$tag = 6;
  var _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok6TSlash__ = new _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok6TSlash();
  function _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok6TCaret() {}
  _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok6TCaret.prototype.$tag = 7;
  var _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok6TCaret__ = new _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok6TCaret();
  function _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok5TLPar() {}
  _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok5TLPar.prototype.$tag = 8;
  var _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok5TLPar__ = new _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok5TLPar();
  function _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok5TRPar() {}
  _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok5TRPar.prototype.$tag = 9;
  var _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok5TRPar__ = new _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok5TRPar();
  function _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok5TLBrk() {}
  _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok5TLBrk.prototype.$tag = 10;
  var _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok5TLBrk__ = new _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok5TLBrk();
  function _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok5TRBrk() {}
  _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok5TRBrk.prototype.$tag = 11;
  var _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok5TRBrk__ = new _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok5TRBrk();
  function _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok6TComma() {}
  _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok6TComma.prototype.$tag = 12;
  var _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok6TComma__ = new _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok6TComma();
  function _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok7TDotDot() {}
  _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok7TDotDot.prototype.$tag = 13;
  var _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok7TDotDot__ = new _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok7TDotDot();
  function _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok5TEqEq() {}
  _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok5TEqEq.prototype.$tag = 14;
  var _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok5TEqEq__ = new _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok5TEqEq();
  function _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok3TEq() {}
  _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok3TEq.prototype.$tag = 15;
  var _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok3TEq__ = new _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok3TEq();
  function _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok8TColonEq() {}
  _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok8TColonEq.prototype.$tag = 16;
  var _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok8TColonEq__ = new _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok8TColonEq();
  function _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok3TPm() {}
  _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok3TPm.prototype.$tag = 17;
  var _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok3TPm__ = new _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok3TPm();
  function _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok4TEof() {}
  _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok4TEof.prototype.$tag = 18;
  var _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok4TEof__ = new _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok4TEof();
  function _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core3TokRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(param0) {
    this._0 = param0;
  }
  _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core3TokRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err.prototype.$tag = 0;
  function _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core3TokRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(param0) {
    this._0 = param0;
  }
  _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core3TokRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok.prototype.$tag = 1;
  function _M0TP410yangyiding15cairn_2dmeasure3src4core5LexSt(param0, param1, param2, param3, param4) {
    this.src = param0;
    this.len = param1;
    this.pos = param2;
    this.line = param3;
    this.col = param4;
  }
  function _M0TPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core5TokenE(param0, param1) {
    this.buf = param0;
    this.len = param1;
  }
  function _M0DTPB6ResultGRPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core5TokenERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(param0) {
    this._0 = param0;
  }
  _M0DTPB6ResultGRPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core5TokenERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err.prototype.$tag = 0;
  function _M0DTPB6ResultGRPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core5TokenERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(param0) {
    this._0 = param0;
  }
  _M0DTPB6ResultGRPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core5TokenERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok.prototype.$tag = 1;
  function _M0DTPB6ResultGRPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core8UnitAtomERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(param0) {
    this._0 = param0;
  }
  _M0DTPB6ResultGRPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core8UnitAtomERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err.prototype.$tag = 0;
  function _M0DTPB6ResultGRPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core8UnitAtomERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(param0) {
    this._0 = param0;
  }
  _M0DTPB6ResultGRPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core8UnitAtomERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok.prototype.$tag = 1;
  function _M0TP410yangyiding15cairn_2dmeasure3src4core3PSt(param0, param1, param2, param3) {
    this.toks = param0;
    this.pos = param1;
    this.cell = param2;
    this.measure_node = param3;
  }
  function _M0DTPB6ResultGORPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core8UnitAtomERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(param0) {
    this._0 = param0;
  }
  _M0DTPB6ResultGORPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core8UnitAtomERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err.prototype.$tag = 0;
  function _M0DTPB6ResultGORPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core8UnitAtomERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(param0) {
    this._0 = param0;
  }
  _M0DTPB6ResultGORPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core8UnitAtomERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok.prototype.$tag = 1;
  function _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(param0) {
    this._0 = param0;
  }
  _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err.prototype.$tag = 0;
  function _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(param0) {
    this._0 = param0;
  }
  _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok.prototype.$tag = 1;
  function _M0DTP410yangyiding15cairn_2dmeasure3src4core4Expr7ELitInt(param0, param1, param2) {
    this._0 = param0;
    this._1 = param1;
    this._2 = param2;
  }
  _M0DTP410yangyiding15cairn_2dmeasure3src4core4Expr7ELitInt.prototype.$tag = 0;
  function _M0DTP410yangyiding15cairn_2dmeasure3src4core4Expr8ELitReal(param0, param1, param2) {
    this._0 = param0;
    this._1 = param1;
    this._2 = param2;
  }
  _M0DTP410yangyiding15cairn_2dmeasure3src4core4Expr8ELitReal.prototype.$tag = 1;
  function _M0DTP410yangyiding15cairn_2dmeasure3src4core4Expr8EMeasure(param0, param1, param2, param3, param4, param5, param6) {
    this._0 = param0;
    this._1 = param1;
    this._2 = param2;
    this._3 = param3;
    this._4 = param4;
    this._5 = param5;
    this._6 = param6;
  }
  _M0DTP410yangyiding15cairn_2dmeasure3src4core4Expr8EMeasure.prototype.$tag = 2;
  function _M0DTP410yangyiding15cairn_2dmeasure3src4core4Expr4EVar(param0, param1) {
    this._0 = param0;
    this._1 = param1;
  }
  _M0DTP410yangyiding15cairn_2dmeasure3src4core4Expr4EVar.prototype.$tag = 3;
  function _M0DTP410yangyiding15cairn_2dmeasure3src4core4Expr5ECall(param0, param1, param2) {
    this._0 = param0;
    this._1 = param1;
    this._2 = param2;
  }
  _M0DTP410yangyiding15cairn_2dmeasure3src4core4Expr5ECall.prototype.$tag = 4;
  function _M0DTP410yangyiding15cairn_2dmeasure3src4core4Expr6EBinop(param0, param1, param2, param3) {
    this._0 = param0;
    this._1 = param1;
    this._2 = param2;
    this._3 = param3;
  }
  _M0DTP410yangyiding15cairn_2dmeasure3src4core4Expr6EBinop.prototype.$tag = 5;
  function _M0DTP410yangyiding15cairn_2dmeasure3src4core4Expr4ENeg(param0, param1) {
    this._0 = param0;
    this._1 = param1;
  }
  _M0DTP410yangyiding15cairn_2dmeasure3src4core4Expr4ENeg.prototype.$tag = 6;
  function _M0DTP410yangyiding15cairn_2dmeasure3src4core4Expr6ERange(param0, param1, param2, param3) {
    this._0 = param0;
    this._1 = param1;
    this._2 = param2;
    this._3 = param3;
  }
  _M0DTP410yangyiding15cairn_2dmeasure3src4core4Expr6ERange.prototype.$tag = 7;
  function _M0DTP410yangyiding15cairn_2dmeasure3src4core4Expr3EEq(param0, param1, param2) {
    this._0 = param0;
    this._1 = param1;
    this._2 = param2;
  }
  _M0DTP410yangyiding15cairn_2dmeasure3src4core4Expr3EEq.prototype.$tag = 8;
  function _M0DTP410yangyiding15cairn_2dmeasure3src4core4Expr6EGroup(param0, param1) {
    this._0 = param0;
    this._1 = param1;
  }
  _M0DTP410yangyiding15cairn_2dmeasure3src4core4Expr6EGroup.prototype.$tag = 9;
  function _M0TP410yangyiding15cairn_2dmeasure3src4core4Span(param0, param1, param2) {
    this.line = param0;
    this.col_start = param1;
    this.col_end = param2;
  }
  function _M0TPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core4ExprE(param0, param1) {
    this.buf = param0;
    this.len = param1;
  }
  function _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4StmtRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(param0) {
    this._0 = param0;
  }
  _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4StmtRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err.prototype.$tag = 0;
  function _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4StmtRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(param0) {
    this._0 = param0;
  }
  _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4StmtRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok.prototype.$tag = 1;
  function _M0DTP410yangyiding15cairn_2dmeasure3src4core4Stmt7SAssign(param0, param1, param2) {
    this._0 = param0;
    this._1 = param1;
    this._2 = param2;
  }
  _M0DTP410yangyiding15cairn_2dmeasure3src4core4Stmt7SAssign.prototype.$tag = 0;
  function _M0DTP410yangyiding15cairn_2dmeasure3src4core4Stmt4SDef(param0, param1, param2, param3) {
    this._0 = param0;
    this._1 = param1;
    this._2 = param2;
    this._3 = param3;
  }
  _M0DTP410yangyiding15cairn_2dmeasure3src4core4Stmt4SDef.prototype.$tag = 1;
  function _M0DTP410yangyiding15cairn_2dmeasure3src4core4Stmt5SExpr(param0) {
    this._0 = param0;
  }
  _M0DTP410yangyiding15cairn_2dmeasure3src4core4Stmt5SExpr.prototype.$tag = 2;
  function _M0DTPB6ResultGORP410yangyiding15cairn_2dmeasure3src4core4StmtRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(param0) {
    this._0 = param0;
  }
  _M0DTPB6ResultGORP410yangyiding15cairn_2dmeasure3src4core4StmtRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err.prototype.$tag = 0;
  function _M0DTPB6ResultGORP410yangyiding15cairn_2dmeasure3src4core4StmtRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(param0) {
    this._0 = param0;
  }
  _M0DTPB6ResultGORP410yangyiding15cairn_2dmeasure3src4core4StmtRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok.prototype.$tag = 1;
  function _M0TPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core9CellInputE(param0, param1) {
    this.buf = param0;
    this.len = param1;
  }
  function _M0TP410yangyiding15cairn_2dmeasure3src4core9CellInput(param0, param1) {
    this.id = param0;
    this.source = param1;
  }
  function $i64_trunc_f64(a) {
    if (Number.isNaN(a)) return 0n;
    if (a >= 9223372036854775807) return 9223372036854775807n;
    if (a <= -9223372036854775808) return 9223372036854775808n;
    return BigInt.asUintN(64, BigInt(Math.trunc(a)));
  }
  function _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasureRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(param0) {
    this._0 = param0;
  }
  _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasureRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err.prototype.$tag = 0;
  function _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasureRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(param0) {
    this._0 = param0;
  }
  _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasureRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok.prototype.$tag = 1;
  function _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(param0) {
    this._0 = param0;
  }
  _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err.prototype.$tag = 0;
  function _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(param0) {
    this._0 = param0;
  }
  _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok.prototype.$tag = 1;
  function _M0TPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core5ValueE(param0, param1) {
    this.buf = param0;
    this.len = param1;
  }
  function $f64_reinterpret_i64(a) {
    $reinterpret_view.setFloat64(0, a, false);
    return BigInt.asUintN(64, $reinterpret_view.getBigUint64(0, false));
  }
  function _M0TPB5ArrayGRPB5ArrayGRPC16bigint6BigIntEE(param0, param1) {
    this.buf = param0;
    this.len = param1;
  }
  function _M0TPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core9BIntervalE(param0, param1) {
    this.buf = param0;
    this.len = param1;
  }
  function _M0TP410yangyiding15cairn_2dmeasure3src4core9BInterval(param0, param1, param2, param3, param4) {
    this.lo = param0;
    this.hi = param1;
    this.shift = param2;
    this.vlo = param3;
    this.vhi = param4;
  }
  function _M0TPB5ArrayGORP410yangyiding15cairn_2dmeasure3src4core5ValueE(param0, param1) {
    this.buf = param0;
    this.len = param1;
  }
  function _M0TPB5ArrayGRPB5ArrayGUsRP410yangyiding15cairn_2dmeasure3src4core5ValueEEE(param0, param1) {
    this.buf = param0;
    this.len = param1;
  }
  function _M0TPB9ArrayViewGUsRP410yangyiding15cairn_2dmeasure3src4core5ValueEE(param0, param1, param2) {
    this.buf = param0;
    this.start = param1;
    this.end = param2;
  }
  function _M0DTPB6ResultGURP410yangyiding15cairn_2dmeasure3src4core5ValueRPB5ArrayGUsRP410yangyiding15cairn_2dmeasure3src4core5ValueEEERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(param0) {
    this._0 = param0;
  }
  _M0DTPB6ResultGURP410yangyiding15cairn_2dmeasure3src4core5ValueRPB5ArrayGUsRP410yangyiding15cairn_2dmeasure3src4core5ValueEEERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err.prototype.$tag = 0;
  function _M0DTPB6ResultGURP410yangyiding15cairn_2dmeasure3src4core5ValueRPB5ArrayGUsRP410yangyiding15cairn_2dmeasure3src4core5ValueEEERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(param0) {
    this._0 = param0;
  }
  _M0DTPB6ResultGURP410yangyiding15cairn_2dmeasure3src4core5ValueRPB5ArrayGUsRP410yangyiding15cairn_2dmeasure3src4core5ValueEEERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok.prototype.$tag = 1;
  function _M0TPB5ArrayGUsRP410yangyiding15cairn_2dmeasure3src4core5ValueEE(param0, param1) {
    this.buf = param0;
    this.len = param1;
  }
  function _M0TP410yangyiding15cairn_2dmeasure3src4core10FormulaSig(param0, param1, param2) {
    this.name = param0;
    this.params = param1;
    this.outputs = param2;
  }
  function _M0DTPB6ResultGRPB5ArrayGlERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(param0) {
    this._0 = param0;
  }
  _M0DTPB6ResultGRPB5ArrayGlERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err.prototype.$tag = 0;
  function _M0DTPB6ResultGRPB5ArrayGlERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(param0) {
    this._0 = param0;
  }
  _M0DTPB6ResultGRPB5ArrayGlERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok.prototype.$tag = 1;
  function _M0TP410yangyiding15cairn_2dmeasure3src4core5PolyC(param0, param1, param2, param3) {
    this.ctx = param0;
    this.scope = param1;
    this.pscope = param2;
    this.unknown = param3;
  }
  function _M0TPB9ArrayViewGUsRPB5ArrayGdEEE(param0, param1, param2) {
    this.buf = param0;
    this.start = param1;
    this.end = param2;
  }
  function _M0DTPB6ResultGRPB5ArrayGdERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(param0) {
    this._0 = param0;
  }
  _M0DTPB6ResultGRPB5ArrayGdERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err.prototype.$tag = 0;
  function _M0DTPB6ResultGRPB5ArrayGdERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(param0) {
    this._0 = param0;
  }
  _M0DTPB6ResultGRPB5ArrayGdERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok.prototype.$tag = 1;
  function _M0TPB5ArrayGRPB5ArrayGdEE(param0, param1) {
    this.buf = param0;
    this.len = param1;
  }
  function _M0DTPB6ResultGlRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(param0) {
    this._0 = param0;
  }
  _M0DTPB6ResultGlRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err.prototype.$tag = 0;
  function _M0DTPB6ResultGlRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(param0) {
    this._0 = param0;
  }
  _M0DTPB6ResultGlRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok.prototype.$tag = 1;
  function _M0TP410yangyiding15cairn_2dmeasure3src4core10FormulaDef(param0, param1, param2, param3) {
    this.name = param0;
    this.params = param1;
    this.outputs = param2;
    this.body = param3;
  }
  function _M0TPB9ArrayViewGUsRP410yangyiding15cairn_2dmeasure3src4core10FormulaDefEE(param0, param1, param2) {
    this.buf = param0;
    this.start = param1;
    this.end = param2;
  }
  function _M0TPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core10CellResultE(param0, param1) {
    this.buf = param0;
    this.len = param1;
  }
  function _M0TP410yangyiding15cairn_2dmeasure3src4core3Ctx(param0, param1, param2, param3, param4, param5, param6) {
    this.env = param0;
    this.formulas = param1;
    this.cell = param2;
    this.serial = param3;
    this.indexes = param4;
    this.depth = param5;
    this.path = param6;
  }
  function _M0TPB5ArrayGUslEE(param0, param1) {
    this.buf = param0;
    this.len = param1;
  }
  function _M0TP410yangyiding15cairn_2dmeasure3src4core10CellResult(param0, param1) {
    this.id = param0;
    this.value = param1;
  }
  function _M0TP410yangyiding15cairn_2dmeasure3src4core10RunOutcome(param0, param1) {
    this.results = param0;
    this.errors = param1;
  }
  function _M0DTPB6ResultGRPC14json4JsonRPC14json10ParseErrorE3Err(param0) {
    this._0 = param0;
  }
  _M0DTPB6ResultGRPC14json4JsonRPC14json10ParseErrorE3Err.prototype.$tag = 0;
  function _M0DTPB6ResultGRPC14json4JsonRPC14json10ParseErrorE2Ok(param0) {
    this._0 = param0;
  }
  _M0DTPB6ResultGRPC14json4JsonRPC14json10ParseErrorE2Ok.prototype.$tag = 1;
  var _M0FP092moonbitlang_2fcore_2fbuiltin_2fStringBuilder_24as_24_40moonbitlang_2fcore_2fbuiltin_2eLogger = { method_0: _M0IPB13StringBuilderPB6Logger13write__string, method_1: _M0IP016_24default__implPB6Logger16write__substringGRPB13StringBuilderE, method_2: _M0IPB13StringBuilderPB6Logger11write__view, method_3: _M0IPB13StringBuilderPB6Logger11write__char, method_4: _M0IP016_24default__implPB6Logger28write__string__interpolationGRPB13StringBuilderE, method_5: _M0IP016_24default__implPB6Logger5writeGRPB13StringBuilderE };
  var _M0FPB18double__max__value = $i64_reinterpret_f64(9218868437227405311n);
  var _M0FPB18double__min__value = $i64_reinterpret_f64(18442240474082181119n);
  var _M0MPC16uint646UInt647mul__hiN4maskS703 = 4294967295n;
  var _M0MPB4Iter4nextN6constrS741GUsRPC14json4JsonEE = 0;
  var _M0MPB4Iter4nextN6constrS742GUsRPC14json4JsonEE = 0;
  var _M0MPB4Iter4IterN6constrS769GUsRPC14json4JsonEE = 0;
  var _M0FPC16double14not__a__number = $i64_reinterpret_f64(9221120237041090561n);
  var _M0FPC16double8infinity = $i64_reinterpret_f64(9218868437227405312n);
  var _M0FPC16double13neg__infinity = $i64_reinterpret_f64(18442240474082181120n);
  var _M0FPC28internal7strconv15range__err__str = "value out of range";
  var _M0FPC28internal7strconv16syntax__err__str = "invalid syntax";
  var _M0FPC28internal7strconv17min__19digit__int = 1000000000000000000n;
  var _M0FPC28internal7strconv27eisel__lemire__pow10__table = [18054884314459144840n, 1671618768450675795n, 11284302696536965525n, 1044761730281672372n, 14105378370671206906n, 5917638181279478369n, 17631722963339008632n, 16620419763454123769n, 11019826852086880395n, 10387762352158827356n, 13774783565108600494n, 8373016921771146291n, 17218479456385750618n, 1242899115359157055n, 10761549660241094136n, 5388497965526861063n, 13451937075301367670n, 6735622456908576329n, 16814921344126709587n, 17642900107990496220n, 10509325840079193492n, 8720969558280366185n, 13136657300098991865n, 10901211947850457732n, 16420821625123739831n, 18238200953240460069n, 10263013515702337394n, 18316404623416369399n, 12828766894627921743n, 13672133742415685941n, 16035958618284902179n, 12478481159592219522n, 10022474136428063862n, 5493207715531443249n, 12528092670535079827n, 16089881681269079869n, 15660115838168849784n, 15500666083158961933n, 9787572398855531115n, 9687916301974351208n, 12234465498569413894n, 7498209359040551106n, 15293081873211767368n, 149389661945913074n, 9558176170757354605n, 93368538716195671n, 11947720213446693256n, 4728396691822632493n, 14934650266808366570n, 5910495864778290617n, 9334156416755229106n, 8305745933913819539n, 11667695520944036383n, 1158810380537498616n, 14584619401180045478n, 15283571030954036982n, 18230774251475056848n, 9881091751837770420n, 11394233907171910530n, 6175682344898606512n, 14242792383964888162n, 16942974967978033949n, 17803490479956110203n, 11955346673117766628n, 11127181549972568877n, 5166248661484910190n, 13908976937465711096n, 11069496845283525642n, 17386221171832138870n, 13836871056604407053n, 10866388232395086794n, 4036358391950366504n, 13582985290493858492n, 14268820026792733938n, 16978731613117323115n, 17836025033490917422n, 10611707258198326947n, 8841672636718129437n, 13264634072747908684n, 6440404777470273892n, 16580792590934885855n, 8050505971837842365n, 10362995369334303659n, 11949095260039733334n, 12953744211667879574n, 10324683056622278764n, 16192180264584849468n, 3682481783923072647n, 10120112665365530917n, 11524923151806696212n, 12650140831706913647n, 571095884476206553n, 15812676039633642058n, 14548927910877421904n, 9882922524771026286n, 13704765962725776594n, 12353653155963782858n, 7907585416552444934n, 15442066444954728573n, 661109733835780360n, 9651291528096705358n, 2719036592861056677n, 12064114410120881697n, 12622167777931096654n, 15080143012651102122n, 1942651667131707105n, 9425089382906938826n, 5825843310384704845n, 11781361728633673532n, 16505676174835656864n, 14726702160792091916n, 2185351144835019464n, 18408377700990114895n, 2731688931043774330n, 11505236063118821809n, 8624834609543440812n, 14381545078898527261n, 15392729280356688919n, 17976931348623159077n, 5405853545163697437n, 11235582092889474423n, 5684501474941004850n, 14044477616111843029n, 2493940825248868159n, 17555597020139803786n, 7729112049988473103n, 10972248137587377366n, 9442381049670183593n, 13715310171984221708n, 2579604275232953683n, 17144137714980277135n, 3224505344041192104n, 10715086071862673209n, 8932844867666826921n, 13393857589828341511n, 15777742103010921555n, 16742321987285426889n, 15110491610336264040n, 10463951242053391806n, 2526528228819083169n, 13079939052566739757n, 12381532322878629770n, 16349923815708424697n, 1641857348316123500n, 10218702384817765435n, 12555375888766046947n, 12773377981022206794n, 11082533842530170780n, 15966722476277758493n, 4629795266307937667n, 9979201547673599058n, 5199465050656154994n, 12474001934591998822n, 15722703350174969551n, 15592502418239998528n, 10430007150863936130n, 9745314011399999080n, 6518754469289960081n, 12181642514249998850n, 8148443086612450102n, 15227053142812498563n, 962181821410786819n, 9516908214257811601n, 16742264702877599426n, 11896135267822264502n, 7092772823314835570n, 14870169084777830627n, 18089338065998320271n, 9293855677986144142n, 8999993282035256217n, 11617319597482680178n, 2026619565689294464n, 14521649496853350222n, 11756646493966393888n, 18152061871066687778n, 5472436080603216552n, 11345038669416679861n, 8031958568804398249n, 14181298336770849826n, 14651634229432885715n, 17726622920963562283n, 9091170749936331336n, 11079139325602226427n, 3376138709496513133n, 13848924157002783033n, 18055231442152805128n, 17311155196253478792n, 8733981247408842698n, 10819471997658424245n, 5458738279630526686n, 13524339997073030306n, 11435108867965546262n, 16905424996341287883n, 5070514048102157020n, 10565890622713304927n, 863228270850154185n, 13207363278391631158n, 14914093393844856443n, 16509204097989538948n, 9419244705451294746n, 10318252561243461842n, 15110399977761835024n, 12897815701554327303n, 9664627935347517973n, 16122269626942909129n, 7469098900757009562n, 10076418516839318205n, 16197401859041600736n, 12595523146049147757n, 6411694268519837208n, 15744403932561434696n, 12626303854077184414n, 9840252457850896685n, 7891439908798240259n, 12300315572313620856n, 14475985904425188227n, 15375394465392026070n, 18094982380531485284n, 9609621540870016294n, 6697677969404790399n, 12012026926087520367n, 17595469498610763806n, 15015033657609400459n, 17382650854836066854n, 9384396036005875287n, 8558313775058847832n, 11730495045007344109n, 6086206200396171886n, 14663118806259180136n, 12219443768922602761n, 18328898507823975170n, 15274304711153253452n, 11455561567389984481n, 14158126462898171311n, 14319451959237480602n, 3862600023340550427n, 17899314949046850752n, 14051622066030463842n, 11187071843154281720n, 8782263791269039901n, 13983839803942852150n, 10977829739086299876n, 17479799754928565188n, 4498915137003099037n, 10924874846830353242n, 12035193997481712706n, 13656093558537941553n, 5820620459997365075n, 17070116948172426941n, 11887461593424094248n, 10668823092607766838n, 9735506505103752857n, 13336028865759708548n, 2946011094524915263n, 16670036082199635685n, 3682513868156144079n, 10418772551374772303n, 4607414176811284001n, 13023465689218465379n, 1147581702586717097n, 16279332111523081723n, 15269535183515560084n, 10174582569701926077n, 7237616480483531100n, 12718228212127407596n, 13658706619031801779n, 15897785265159259495n, 17073383273789752224n, 9936115790724537184n, 17588393573759676996n, 12420144738405671481n, 3538747893490044629n, 15525180923007089351n, 9035120885289943691n, 9703238076879430844n, 12564479580947296663n, 12129047596099288555n, 15705599476184120828n, 15161309495124110694n, 15020313326802763131n, 9475818434452569184n, 4776009810824339053n, 11844773043065711480n, 5970012263530423816n, 14805966303832139350n, 7462515329413029771n, 9253728939895087094n, 52386062455755702n, 11567161174868858867n, 9288854614924470436n, 14458951468586073584n, 6999382250228200141n, 18073689335732591980n, 8749227812785250177n, 11296055834832869987n, 14691639419845557168n, 14120069793541087484n, 13752863256379558556n, 17650087241926359355n, 17191079070474448196n, 11031304526203974597n, 8438581409832836170n, 13789130657754968246n, 15159912780718433117n, 17236413322193710308n, 9726518939043265588n, 10772758326371068942n, 15302446373756816800n, 13465947907963836178n, 9904685930341245193n, 16832434884954795223n, 3157485376071780683n, 10520271803096747014n, 8890957387685944783n, 13150339753870933768n, 1890324697752655170n, 16437924692338667210n, 2362905872190818963n, 10273702932711667006n, 6088502188546649756n, 12842128665889583757n, 16833999772538088003n, 16052660832361979697n, 7207441660390446292n, 10032913020226237310n, 16033866083812498692n, 12541141275282796638n, 10818960567910847557n, 15676426594103495798n, 4300328673033783639n, 9797766621314684873n, 16522763475928278486n, 12247208276643356092n, 6818396289628184396n, 15309010345804195115n, 8522995362035230495n, 9568131466127621947n, 3021029092058325107n, 11960164332659527433n, 17611344420355070096n, 14950205415824409292n, 8179122470161673908n, 9343878384890255807n, 14335323580705822000n, 11679847981112819759n, 13307468457454889596n, 14599809976391024699n, 12022649553391224092n, 18249762470488780874n, 10416625923311642211n, 11406101544055488046n, 11122077220497164286n, 14257626930069360058n, 4679224488766679549n, 17822033662586700072n, 15072402647813125244n, 11138771039116687545n, 9420251654883203278n, 13923463798895859431n, 16387000587031392001n, 17404329748619824289n, 15872064715361852097n, 10877706092887390181n, 3002511419460075705n, 13597132616109237726n, 8364825292752482535n, 16996415770136547158n, 1232659579085827361n, 10622759856335341973n, 14605470292210805812n, 13278449820419177467n, 4421779809981343554n, 16598062275523971834n, 915538744049291538n, 10373788922202482396n, 5183897733458195115n, 12967236152753102995n, 6479872166822743894n, 16209045190941378744n, 3488154190101041964n, 10130653244338361715n, 2180096368813151227n, 12663316555422952143n, 16560178516298602746n, 15829145694278690179n, 16088537126945865529n, 9893216058924181362n, 7749492695127472003n, 12366520073655226703n, 463493832054564196n, 15458150092069033378n, 14414425345350368957n, 9661343807543145861n, 13620701859271368502n, 12076679759428932327n, 3190819268807046916n, 15095849699286165408n, 17823582141290972357n, 9434906062053853380n, 11139738838306857723n, 11793632577567316725n, 13924673547883572154n, 14742040721959145907n, 3570783879572301480n, 18427550902448932383n, 18298537904747540562n, 11517219314030582739n, 18354115218108294707n, 14396524142538228424n, 18330958004207980480n, 17995655178172785531n, 4466953431550423984n, 11247284486357990957n, 486002885505321038n, 14059105607947488696n, 5219189625309039202n, 17573882009934360870n, 6523987031636299002n, 10983676256208975543n, 17912549950054850588n, 13729595320261219429n, 17779001419141175331n, 17161994150326524287n, 8388693718644305452n, 10726246343954077679n, 12160462601793772764n, 13407807929942597099n, 10588892233814828051n, 16759759912428246374n, 8624429273841147159n, 10474849945267653984n, 778582277723329070n, 13093562431584567480n, 973227847154161338n, 16366953039480709350n, 1216534808942701673n, 10229345649675443343n, 14595392310871352257n, 12786682062094304179n, 13632554370161802418n, 15983352577617880224n, 12429006944274865118n, 9989595361011175140n, 7768129340171790699n, 12486994201263968925n, 9710161675214738374n, 15608742751579961156n, 16749388112445810871n, 9755464219737475723n, 1244995533423855986n, 12194330274671844653n, 15391302472061983695n, 15242912843339805817n, 5404070034795315907n, 9526820527087378635n, 14906758817815542202n, 11908525658859223294n, 14021762503842039848n, 14885657073574029118n, 8303831092947774002n, 9303535670983768199n, 578208414664970847n, 11629419588729710248n, 14557818573613377271n, 14536774485912137810n, 18197273217016721589n, 18170968107390172263n, 13523219484416126178n, 11356855067118857664n, 15369541205401160717n, 14196068833898572081n, 765182433041899281n, 17745086042373215101n, 5568164059729762005n, 11090678776483259438n, 5785945546544795205n, 13863348470604074297n, 16455803970035769814n, 17329185588255092872n, 6734696907262548556n, 10830740992659433045n, 4209185567039092847n, 13538426240824291306n, 9873167977226253963n, 16923032801030364133n, 3118087934678041646n, 10576895500643977583n, 4254647968387469981n, 13221119375804971979n, 706623942056949572n, 16526399219756214973n, 14718337982853350677n, 10328999512347634358n, 11504804248497038125n, 12911249390434542948n, 5157633273766521849n, 16139061738043178685n, 6447041592208152311n, 10086913586276986678n, 6335244004343789146n, 12608641982846233347n, 17142427042284512241n, 15760802478557791684n, 16816347784428252397n, 9850501549098619803n, 1286845328412881940n, 12313126936373274753n, 15443614715798266137n, 15391408670466593442n, 5469460339465668959n, 9619630419041620901n, 8030098730593431003n, 12024538023802026126n, 14649309431669176658n, 15030672529752532658n, 9088264752731695015n, 9394170331095332911n, 10291851488884697288n, 11742712913869166139n, 8253128342678483706n, 14678391142336457674n, 5704724409920716729n, 18347988927920572092n, 16354277549255671720n, 11467493079950357558n, 998051431430019017n, 14334366349937946947n, 10470936326142299579n, 17917957937422433684n, 8476984389250486570n, 11198723710889021052n, 14521487280136329914n, 13998404638611276315n, 18151859100170412392n, 17498005798264095394n, 18078137856785627587n, 10936253623915059621n, 15910522178918405146n, 13670317029893824527n, 6053094668365842720n, 17087896287367280659n, 2954682317029915496n, 10679935179604550411n, 17987577512639554849n, 13349918974505688014n, 17872785872372055657n, 16687398718132110018n, 13117610303610293764n, 10429624198832568761n, 12810192458183821506n, 13037030248540710952n, 2177682517447613171n, 16296287810675888690n, 2722103146809516464n, 10185179881672430431n, 6313000485183335694n, 12731474852090538039n, 3279564588051781713n, 15914343565113172548n, 17934513790346890853n, 9946464728195732843n, 1985699082112030975n, 12433080910244666053n, 16317181907922202431n, 15541351137805832567n, 6561419329620589327n, 9713344461128645354n, 11018416108653950185n, 12141680576410806693n, 4549648098962661924n, 15177100720513508366n, 10298746142130715309n, 9485687950320942729n, 1825030320404309164n, 11857109937901178411n, 6892973918932774359n, 14821387422376473014n, 4004531380238580045n, 9263367138985295633n, 16337890167931276240n, 11579208923731619542n, 6587304654631931588n, 14474011154664524427n, 17457502855144690293n, 18092513943330655534n, 17210192550503474962n, 11307821214581659709n, 6144684325637283947n, 14134776518227074636n, 12292541425473992838n, 17668470647783843295n, 15365676781842491048n, 11042794154864902059n, 16521077016292638761n, 13803492693581127574n, 16039660251938410547n, 17254365866976409468n, 10826203278068237376n, 10783978666860255917n, 15989749085647424168n, 13479973333575319897n, 6152128301777116498n, 16849966666969149871n, 12301846395648783526n, 10531229166855718669n, 14606183024921571560n, 13164036458569648337n, 4422670725869800738n, 16455045573212060421n, 10140024425764638826n, 10284403483257537763n, 8643358275316593218n, 12855504354071922204n, 6192511825718353619n, 16069380442589902755n, 7740639782147942024n, 10043362776618689222n, 2532056854628769813n, 12554203470773361527n, 12388443105140738074n, 15692754338466701909n, 10873867862998534689n, 9807971461541688693n, 9102010423587778132n, 12259964326927110866n, 15989199047912110569n, 15324955408658888583n, 10763126773035362404n, 9578097130411805364n, 13644483260788183358n, 11972621413014756705n, 17055604075985229198n, 14965776766268445882n, 7484447039699372786n, 9353610478917778676n, 9289465418239495895n, 11692013098647223345n, 11611831772799369869n, 14615016373309029182n, 679731660717048624n, 18268770466636286477n, 10073036612751086588n, 11417981541647679048n, 8601490892183123069n, 14272476927059598810n, 10751863615228903837n, 17840596158824498513n, 4216457482181353988n, 11150372599265311570n, 14164500972431816002n, 13937965749081639463n, 8482254178684994195n, 17422457186352049329n, 5991131704928854840n, 10889035741470030830n, 15273672361649004035n, 13611294676837538538n, 9868718415206479236n, 17014118346046923173n, 3112525982153323237n, 10633823966279326983n, 4251171748059520975n, 13292279957849158729n, 702278666647013314n, 16615349947311448411n, 5489534351736154547n, 10384593717069655257n, 1125115960621402640n, 12980742146337069071n, 6018080969204141204n, 16225927682921336339n, 2910915193077788601n, 10141204801825835211n, 17960223060169475539n, 12676506002282294014n, 17838592806784456520n, 15845632502852867518n, 13074868971625794843n, 9903520314283042199n, 3560107088838733872n, 12379400392853802748n, 18285191916330581053n, 15474250491067253436n, 4409745821703674700n, 9671406556917033397n, 11979463175419572495n, 12089258196146291747n, 1139270913992301907n, 15111572745182864683n, 15259146697772541096n, 9444732965739290427n, 7231123676894144233n, 11805916207174113034n, 4427218577690292387n, 14757395258967641292n, 14757395258967641292n, 9223372036854775808n, 0n, 11529215046068469760n, 0n, 14411518807585587200n, 0n, 18014398509481984000n, 0n, 11258999068426240000n, 0n, 14073748835532800000n, 0n, 17592186044416000000n, 0n, 10995116277760000000n, 0n, 13743895347200000000n, 0n, 17179869184000000000n, 0n, 10737418240000000000n, 0n, 13421772800000000000n, 0n, 16777216000000000000n, 0n, 10485760000000000000n, 0n, 13107200000000000000n, 0n, 16384000000000000000n, 0n, 10240000000000000000n, 0n, 12800000000000000000n, 0n, 16000000000000000000n, 0n, 10000000000000000000n, 0n, 12500000000000000000n, 0n, 15625000000000000000n, 0n, 9765625000000000000n, 0n, 12207031250000000000n, 0n, 15258789062500000000n, 0n, 9536743164062500000n, 0n, 11920928955078125000n, 0n, 14901161193847656250n, 0n, 9313225746154785156n, 4611686018427387904n, 11641532182693481445n, 5764607523034234880n, 14551915228366851806n, 11817445422220181504n, 18189894035458564758n, 5548434740920451072n, 11368683772161602973n, 17302829768357445632n, 14210854715202003717n, 7793479155164643328n, 17763568394002504646n, 14353534962383192064n, 11102230246251565404n, 4359273333062107136n, 13877787807814456755n, 5449091666327633920n, 17347234759768070944n, 2199678564482154496n, 10842021724855044340n, 1374799102801346560n, 13552527156068805425n, 1718498878501683200n, 16940658945086006781n, 6759809616554491904n, 10587911840678754238n, 6530724019560251392n, 13234889800848442797n, 17386777061305090048n, 16543612251060553497n, 7898413271349198848n, 10339757656912845935n, 16465723340661719040n, 12924697071141057419n, 15970468157399760896n, 16155871338926321774n, 15351399178322313216n, 10097419586828951109n, 4982938468024057856n, 12621774483536188886n, 10840359103457460224n, 15777218104420236108n, 4327076842467049472n, 9860761315262647567n, 11927795063396681728n, 12325951644078309459n, 10298057810818464256n, 15407439555097886824n, 8260886245095692416n, 9629649721936179265n, 5163053903184807760n, 12037062152420224081n, 11065503397408397604n, 15046327690525280101n, 18443565265187884909n, 9403954806578300063n, 13833071299956122020n, 11754943508222875079n, 12679653106517764621n, 14693679385278593849n, 11237880364719817872n, 18367099231598242312n, 212292400617608628n, 11479437019748901445n, 132682750386005392n, 14349296274686126806n, 4777539456409894645n, 17936620343357658507n, 15195296357367144114n, 11210387714598536567n, 7191217214140771119n, 14012984643248170709n, 4377335499248575995n, 17516230804060213386n, 10083355392488107898n, 10947644252537633366n, 10913783138732455340n, 13684555315672041708n, 4418856886560793367n, 17105694144590052135n, 5523571108200991709n, 10691058840368782584n, 10369760970266701674n, 13363823550460978230n, 12962201212833377092n, 16704779438076222788n, 6979379479186945558n, 10440487148797639242n, 13585484211346616781n, 13050608935997049053n, 7758483227328495169n, 16313261169996311316n, 14309790052588006865n, 10195788231247694572n, 18166990819722280098n, 12744735289059618216n, 4261994450943298507n, 15930919111324522770n, 5327493063679123134n, 9956824444577826731n, 7941369183226839863n, 12446030555722283414n, 5315025460606161924n, 15557538194652854267n, 15867153862612478214n, 9723461371658033917n, 7611128154919104931n, 12154326714572542396n, 14125596212076269068n, 15192908393215677995n, 17656995265095336336n, 9495567745759798747n, 8729779031470891258n, 11869459682199748434n, 6300537770911226168n, 14836824602749685542n, 17099044250493808518n, 9273015376718553464n, 6075216638131242420n, 11591269220898191830n, 7594020797664053025n, 14489086526122739788n, 269153960225290473n, 18111358157653424735n, 336442450281613091n, 11319598848533390459n, 7127805559067090038n, 14149498560666738074n, 4298070930406474644n, 17686873200833422592n, 14595960699862869113n, 11054295750520889120n, 9122475437414293195n, 13817869688151111400n, 11403094296767866494n, 17272337110188889250n, 14253867870959833118n, 10795210693868055781n, 13520353437777283602n, 13494013367335069727n, 3065383741939440791n, 16867516709168837158n, 17666787732706464701n, 10542197943230523224n, 6430056314514152534n, 13177747429038154030n, 8037570393142690668n, 16472184286297692538n, 823590954573587527n, 10295115178936057836n, 5126430365035880108n, 12868893973670072295n, 6408037956294850135n, 16086117467087590369n, 3398361426941174765n, 10053823416929743980n, 13653190937906703988n, 12567279271162179975n, 17066488672383379985n, 15709099088952724969n, 16721424822051837077n, 9818186930595453106n, 3533361486141316317n, 12272733663244316382n, 13640073894531421205n, 15340917079055395478n, 7826720331309500698n, 9588073174409622174n, 280014188641050032n, 11985091468012027717n, 9573389772656088348n, 14981364335015034646n, 16578423234247498339n, 9363352709384396654n, 5749828502977298558n, 11704190886730495817n, 16410657665576399005n, 14630238608413119772n, 6678264026688335045n, 18287798260516399715n, 8347830033360418806n, 11429873912822749822n, 2911550761636567802n, 14287342391028437277n, 12862810488900485560n, 17859177988785546597n, 2243455055843443238n, 11161986242990966623n, 3708002419115845976n, 13952482803738708279n, 23317005467419566n, 17440603504673385348n, 13864204312116438170n, 10900377190420865842n, 17888499731927549664n, 13625471488026082303n, 13137252628054661272n, 17031839360032602879n, 11809879766640938686n, 10644899600020376799n, 14298703881791668535n, 13306124500025470999n, 13261693833812197764n, 16632655625031838749n, 11965431273837859301n, 10395409765644899218n, 9784237555362356015n, 12994262207056124023n, 3006924907348169211n, 16242827758820155028n, 17593714189467375226n, 10151767349262596893n, 1772699331562333708n, 12689709186578246116n, 6827560182880305039n, 15862136483222807645n, 8534450228600381299n, 9913835302014254778n, 7639874402088932264n, 12392294127517818473n, 326470965756389522n, 15490367659397273091n, 5019774725622874806n, 9681479787123295682n, 831516194300602802n, 12101849733904119602n, 10262767279730529310n, 15127312167380149503n, 3605087062808385830n, 9454570104612593439n, 9170708441896323000n, 11818212630765741799n, 6851699533943015846n, 14772765788457177249n, 3952938399001381903n, 9232978617785735780n, 13999801545444333449n, 11541223272232169725n, 17499751931805416812n, 14426529090290212157n, 8039631859474607303n, 18033161362862765196n, 14661225842770647033n, 11270725851789228247n, 18386638188586430203n, 14088407314736535309n, 18371611717305649850n, 17610509143420669137n, 9129456591349898601n, 11006568214637918210n, 17235125415662156385n, 13758210268297397763n, 12320534732722919674n, 17197762835371747204n, 10788982397476261688n, 10748601772107342002n, 15966486035277439363n, 13435752215134177503n, 10734735507242023396n, 16794690268917721879n, 8806733365625141341n, 10496681418073576174n, 12421737381156795194n, 13120851772591970218n, 6303799689591218185n, 16401064715739962772n, 17103121648843798539n, 10250665447337476733n, 1466078993672598279n, 12813331809171845916n, 6444284760518135752n, 16016664761464807395n, 8055355950647669691n, 10010415475915504622n, 2728754459941099604n, 12513019344894380777n, 12634315111781150314n, 15641274181117975972n, 1957835834444274180n, 9775796363198734982n, 10447019433382447170n, 12219745453998418728n, 3835402254873283155n, 15274681817498023410n, 4794252818591603944n, 9546676135936264631n, 7608094030047140369n, 11933345169920330789n, 4898431519131537557n, 14916681462400413486n, 10734725417341809851n, 9322925914000258429n, 2097517367411243253n, 11653657392500323036n, 7233582727691441970n, 14567071740625403795n, 9041978409614302462n, 18208839675781754744n, 6690786993590490174n, 11380524797363596715n, 4181741870994056359n, 14225655996704495894n, 615491320315182544n, 17782069995880619867n, 9992736187248753989n, 11113793747425387417n, 3939617107816777291n, 13892242184281734271n, 9536207403198359517n, 17365302730352167839n, 7308573235570561493n, 10853314206470104899n, 11485387299872682789n, 13566642758087631124n, 9745048106413465582n, 16958303447609538905n, 12181310133016831978n, 10598939654755961816n, 695789805494438130n, 13248674568444952270n, 869737256868047663n, 16560843210556190337n, 10310543607939835386n, 10350527006597618960n, 17973304801030866876n, 12938158758247023701n, 4019886927579031980n, 16172698447808779626n, 9636544677901177879n, 10107936529880487266n, 10634526442115624078n, 12634920662350609083n, 4069786015789754290n, 15793650827938261354n, 475546501309804958n, 9871031767461413346n, 4908902581746016003n, 12338789709326766682n, 15359500264037295811n, 15423487136658458353n, 9976003293191843956n, 9639679460411536470n, 17764217104313372233n, 12049599325514420588n, 12981899343536939483n, 15061999156893025735n, 16227374179421174354n, 9413749473058141084n, 17059637889779315827n, 11767186841322676356n, 2877803288514593168n, 14708983551653345445n, 3597254110643241460n, 18386229439566681806n, 9108253656731439729n, 11491393399729176129n, 1080972517029761926n, 14364241749661470161n, 5962901664714590312n, 17955302187076837701n, 12065313099320625794n, 11222063866923023563n, 9846663696289085073n, 14027579833653779454n, 7696643601933968437n, 17534474792067224318n, 397432465562684739n, 10959046745042015198n, 14083453346258841674n, 13698808431302518998n, 8380944645968776284n, 17123510539128148748n, 1252808770606194547n, 10702194086955092967n, 10006377518483647400n, 13377742608693866209n, 7896285879677171346n, 16722178260867332761n, 14482043368023852087n, 10451361413042082976n, 2133748077373825698n, 13064201766302603720n, 2667185096717282123n, 16330252207878254650n, 3333981370896602653n, 10206407629923909156n, 6695424375237764562n, 12758009537404886445n, 8369280469047205703n, 15947511921756108056n, 15073286604736395033n, 9967194951097567535n, 9420804127960246895n, 12458993688871959419n, 7164319141522920715n, 15573742111089949274n, 4343712908476262990n, 9733588819431218296n, 7326506586225052273n, 12166986024289022870n, 9158133232781315341n, 15208732530361278588n, 2224294504121868368n, 9505457831475799117n, 10613556101930943538n, 11881822289344748896n, 17878631145841067327n, 14852277861680936121n, 3901544858591782542n, 9282673663550585075n, 13967680582688333849n, 11603342079438231344n, 12847914709933029407n, 14504177599297789180n, 16059893387416286759n, 18130221999122236476n, 1628122660560806833n, 11331388749451397797n, 10240948699705280078n, 14164235936814247246n, 17412871893058988002n, 17705294921017809058n, 12542717829468959195n, 11065809325636130661n, 12450884661845487401n, 13832261657045163327n, 1728547772024695539n, 17290327071306454158n, 15995742770313033136n, 10806454419566533849n, 5385653213018257806n, 13508068024458167311n, 11343752534700210161n, 16885085030572709139n, 9568004649947874797n, 10553178144107943212n, 3674159897003727796n, 13191472680134929015n, 4592699871254659745n, 16489340850168661269n, 1129188820640936778n, 10305838031355413293n, 3011586022114279438n, 12882297539194266616n, 8376168546070237202n, 16102871923992833270n, 10470210682587796502n, 10064294952495520794n, 1932195658189984910n, 12580368690619400992n, 11638616609592256945n, 15725460863274251240n, 14548270761990321182n, 9828413039546407025n, 9092669226243950738n, 12285516299433008781n, 15977522551232326327n, 15356895374291260977n, 6136845133758244197n, 9598059608932038110n, 15364743254667372383n, 11997574511165047638n, 9982557031479439671n, 14996968138956309548n, 3254824252494523781n, 9373105086847693467n, 11257637194663853171n, 11716381358559616834n, 9460360474902428559n, 14645476698199521043n, 2602078556773259891n, 18306845872749401303n, 17087656251248738576n, 11441778670468375814n, 17597314184671543466n, 14302223338085469768n, 12773270693984653525n, 17877779172606837210n, 15966588367480816906n, 11173611982879273256n, 14590803748102898470n, 13967014978599091570n, 18238504685128623088n, 17458768723248864463n, 13574758819556003052n, 10911730452030540289n, 15401753289863583763n, 13639663065038175362n, 5417133557047315992n, 17049578831297719202n, 15994788983163920798n, 10655986769561074501n, 14608429132904838403n, 13319983461951343127n, 4425478360848884291n, 16649979327439178909n, 920161932633717460n, 10406237079649486818n, 2880944217109767365n, 13007796349561858522n, 12824552308241985014n, 16259745436952323153n, 6807318348447705459n, 10162340898095201970n, 15783789013848285672n, 12702926122619002463n, 10506364230455581282n, 15878657653273753079n, 8521269269642088699n, 9924161033296095674n, 12243322321167387293n, 12405201291620119593n, 6080780864604458308n, 15506501614525149491n, 12212662099182960789n, 9691563509078218432n, 5327070802775656541n, 12114454386347773040n, 6658838503469570676n, 15143067982934716300n, 8323548129336963345n, 9464417489334197687n, 14425589617690377899n, 11830521861667747109n, 13420301003685584469n, 14788152327084683887n, 2940318199324816875n, 9242595204427927429n, 8755227902219092403n, 11553244005534909286n, 15555720896201253407n, 14441555006918636608n, 10221279083396790951n, 18051943758648295760n, 12776598854245988689n, 11282464849155184850n, 7985374283903742931n, 14103081061443981063n, 758345818024902856n, 17628851326804976328n, 14782990327813292282n, 11018032079253110205n, 9239368954883307676n, 13772540099066387756n, 16160897212031522499n, 17215675123832984696n, 1754377441329851508n, 10759796952395615435n, 1096485900831157192n, 13449746190494519293n, 15205665431321110202n, 16812182738118149117n, 5172023733869224041n, 10507614211323843198n, 5538357842881958977n, 13134517764154803997n, 16146319340457224530n, 16418147205193504997n, 6347841120289366950n, 10261342003245940623n, 6273243709394548296n, 12826677504057425779n, 3229868618315797466n, 16033346880071782223n, 17872393828176910545n, 10020841800044863889n, 18087775170251650946n, 12526052250056079862n, 8774660907532399971n, 15657565312570099828n, 1744954097560724156n, 9785978320356312392n, 10313968347830228405n, 12232472900445390490n, 12892460434787785506n, 15290591125556738113n, 6892203506629956075n, 9556619453472961320n, 15836842237712192307n, 11945774316841201651n, 1349308723430688768n, 14932217896051502063n, 15521693959570524672n, 9332636185032188789n, 16618587752372659776n, 11665795231290235987n, 6938176635183661008n, 14582244039112794984n, 4061034775552188356n, 18227805048890993730n, 5076293469440235445n, 11392378155556871081n, 7784369436827535057n, 14240472694446088851n, 14342147814461806725n, 17800590868057611064n, 13315998749649870503n, 11125369292536006915n, 8322499218531169064n, 13906711615670008644n, 5791438004736573426n, 17383389519587510805n, 7239297505920716783n, 10864618449742194253n, 6830403950414141941n, 13580773062177742816n, 13149690956445065330n, 16975966327722178520n, 16437113695556331663n, 10609978954826361575n, 10273196059722707289n, 13262473693532951969n, 8229809056225996208n, 16578092116916189961n, 14898947338709883164n, 10361307573072618726n, 2394313059052595121n, 12951634466340773407n, 12216263360670519709n, 16189543082925966759n, 10658643182410761733n, 10118464426828729224n, 13579181016647807939n, 12648080533535911530n, 16973976270809759924n, 15810100666919889413n, 11994098301657424097n, 9881312916824930883n, 9802154447749584012n, 12351641146031163604n, 7641007041259592112n, 15439551432538954505n, 9551258801574490140n, 9649719645336846565n, 17498751797052526097n, 12062149556671058207n, 8038381691033493909n, 15077686945838822759n, 5436291095364479483n];
  var _M0FPC28internal7strconv12double__info = new _M0TPC28internal7strconv9FloatInfo(52, 11, -1023);
  var _M0FPC28internal7strconv25min__exponent__fast__path = 18446744073709551594n;
  var _M0FPC28internal7strconv25max__exponent__fast__path = 22n;
  var _M0FPC28internal7strconv36max__exponent__disguised__fast__path = 37n;
  var _M0FPC28internal7strconv25max__mantissa__fast__path = 9007199254740992n;
  var _M0FPC28internal7strconv6powtab = [1, 3, 6, 9, 13, 16, 19, 23, 26, 29, 33, 36, 39, 43, 46, 49, 53, 56, 59];
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2500 = { _0: 0, _1: "" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2501 = { _0: 1, _1: "5" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2502 = { _0: 1, _1: "25" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2503 = { _0: 1, _1: "125" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2504 = { _0: 2, _1: "625" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2505 = { _0: 2, _1: "3125" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2506 = { _0: 2, _1: "15625" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2507 = { _0: 3, _1: "78125" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2508 = { _0: 3, _1: "390625" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2509 = { _0: 3, _1: "1953125" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2510 = { _0: 4, _1: "9765625" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2511 = { _0: 4, _1: "48828125" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2512 = { _0: 4, _1: "244140625" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2513 = { _0: 4, _1: "1220703125" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2514 = { _0: 5, _1: "6103515625" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2515 = { _0: 5, _1: "30517578125" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2516 = { _0: 5, _1: "152587890625" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2517 = { _0: 6, _1: "762939453125" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2518 = { _0: 6, _1: "3814697265625" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2519 = { _0: 6, _1: "19073486328125" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2520 = { _0: 7, _1: "95367431640625" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2521 = { _0: 7, _1: "476837158203125" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2522 = { _0: 7, _1: "2384185791015625" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2523 = { _0: 7, _1: "11920928955078125" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2524 = { _0: 8, _1: "59604644775390625" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2525 = { _0: 8, _1: "298023223876953125" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2526 = { _0: 8, _1: "1490116119384765625" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2527 = { _0: 9, _1: "7450580596923828125" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2528 = { _0: 9, _1: "37252902984619140625" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2529 = { _0: 9, _1: "186264514923095703125" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2530 = { _0: 10, _1: "931322574615478515625" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2531 = { _0: 10, _1: "4656612873077392578125" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2532 = { _0: 10, _1: "23283064365386962890625" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2533 = { _0: 10, _1: "116415321826934814453125" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2534 = { _0: 11, _1: "582076609134674072265625" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2535 = { _0: 11, _1: "2910383045673370361328125" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2536 = { _0: 11, _1: "14551915228366851806640625" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2537 = { _0: 12, _1: "72759576141834259033203125" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2538 = { _0: 12, _1: "363797880709171295166015625" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2539 = { _0: 12, _1: "1818989403545856475830078125" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2540 = { _0: 13, _1: "9094947017729282379150390625" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2541 = { _0: 13, _1: "45474735088646411895751953125" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2542 = { _0: 13, _1: "227373675443232059478759765625" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2543 = { _0: 13, _1: "1136868377216160297393798828125" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2544 = { _0: 14, _1: "5684341886080801486968994140625" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2545 = { _0: 14, _1: "28421709430404007434844970703125" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2546 = { _0: 14, _1: "142108547152020037174224853515625" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2547 = { _0: 15, _1: "710542735760100185871124267578125" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2548 = { _0: 15, _1: "3552713678800500929355621337890625" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2549 = { _0: 15, _1: "17763568394002504646778106689453125" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2550 = { _0: 16, _1: "88817841970012523233890533447265625" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2551 = { _0: 16, _1: "444089209850062616169452667236328125" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2552 = { _0: 16, _1: "2220446049250313080847263336181640625" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2553 = { _0: 16, _1: "11102230246251565404236316680908203125" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2554 = { _0: 17, _1: "55511151231257827021181583404541015625" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2555 = { _0: 17, _1: "277555756156289135105907917022705078125" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2556 = { _0: 17, _1: "1387778780781445675529539585113525390625" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2557 = { _0: 18, _1: "6938893903907228377647697925567626953125" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2558 = { _0: 18, _1: "34694469519536141888238489627838134765625" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2559 = { _0: 18, _1: "173472347597680709441192448139190673828125" };
  var _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2560 = { _0: 19, _1: "867361737988403547205962240695953369140625" };
  var _M0FPC28internal7strconv19left__shift__cheats = [_M0FPC28internal7strconv19left__shift__cheatsN5tupleS2500, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2501, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2502, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2503, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2504, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2505, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2506, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2507, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2508, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2509, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2510, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2511, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2512, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2513, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2514, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2515, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2516, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2517, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2518, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2519, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2520, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2521, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2522, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2523, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2524, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2525, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2526, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2527, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2528, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2529, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2530, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2531, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2532, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2533, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2534, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2535, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2536, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2537, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2538, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2539, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2540, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2541, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2542, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2543, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2544, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2545, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2546, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2547, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2548, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2549, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2550, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2551, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2552, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2553, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2554, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2555, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2556, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2557, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2558, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2559, _M0FPC28internal7strconv19left__shift__cheatsN5tupleS2560];
  var _M0FPC28internal7strconv10int__pow10 = [1n, 10n, 100n, 1000n, 10000n, 100000n, 1000000n, 10000000n, 100000000n, 1000000000n, 10000000000n, 100000000000n, 1000000000000n, 10000000000000n, 100000000000000n, 1000000000000000n];
  var _M0FPC28internal7strconv5table = [1, 10, 100, 1000, 10000, 100000, 1000000, 10000000, 100000000, 1000000000, 10000000000, 100000000000, 1e+012, 1e+013, 1e+014, 1e+015, 1e+016, 1e+017, 1e+018, 1e+019, 1e+020, 1e+021, 1e+022, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  var _M0FPC28internal7strconv12checked__mulN6constrS2726 = 0n;
  var _M0FPC14json4null = _M0DTPC14json4Json4Null__;
  var _M0FPC14json17int__pow10__table = [1n, 10n, 100n, 1000n, 10000n, 100000n, 1000000n, 10000000n, 100000000n, 1000000000n, 10000000000n, 100000000000n, 1000000000000n, 10000000000000n, 100000000000000n, 1000000000000000n];
  var _M0FPC14json12pow10__table = [1, 10, 100, 1000, 10000, 100000, 1000000, 10000000, 100000000, 1000000000, 10000000000, 100000000000, 1e+012, 1e+013, 1e+014, 1e+015, 1e+016, 1e+017, 1e+018, 1e+019, 1e+020, 1e+021, 1e+022, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  var _M0FPC14json12checked__mulN6constrS2999 = 0n;
  var _M0FP410yangyiding15cairn_2dmeasure3src4core14b__unit__names = new _M0TPB5ArrayGsE(["m", "cm", "mm", "kg", "g", "s", "ms"], 7);
  var _M0FP410yangyiding15cairn_2dmeasure3src4core13b__unit__defsN5tupleS3527 = { _0: "m", _1: 1, _2: "m" };
  var _M0FP410yangyiding15cairn_2dmeasure3src4core13b__unit__defsN5tupleS3528 = { _0: "cm", _1: 0.01, _2: "m" };
  var _M0FP410yangyiding15cairn_2dmeasure3src4core13b__unit__defsN5tupleS3529 = { _0: "mm", _1: 0.001, _2: "m" };
  var _M0FP410yangyiding15cairn_2dmeasure3src4core13b__unit__defsN5tupleS3530 = { _0: "kg", _1: 1, _2: "kg" };
  var _M0FP410yangyiding15cairn_2dmeasure3src4core13b__unit__defsN5tupleS3531 = { _0: "g", _1: 0.001, _2: "kg" };
  var _M0FP410yangyiding15cairn_2dmeasure3src4core13b__unit__defsN5tupleS3532 = { _0: "s", _1: 1, _2: "s" };
  var _M0FP410yangyiding15cairn_2dmeasure3src4core13b__unit__defsN5tupleS3533 = { _0: "ms", _1: 0.001, _2: "s" };
  var _M0FP410yangyiding15cairn_2dmeasure3src4core13b__unit__defs = new _M0TPB5ArrayGUsdsEE([_M0FP410yangyiding15cairn_2dmeasure3src4core13b__unit__defsN5tupleS3527, _M0FP410yangyiding15cairn_2dmeasure3src4core13b__unit__defsN5tupleS3528, _M0FP410yangyiding15cairn_2dmeasure3src4core13b__unit__defsN5tupleS3529, _M0FP410yangyiding15cairn_2dmeasure3src4core13b__unit__defsN5tupleS3530, _M0FP410yangyiding15cairn_2dmeasure3src4core13b__unit__defsN5tupleS3531, _M0FP410yangyiding15cairn_2dmeasure3src4core13b__unit__defsN5tupleS3532, _M0FP410yangyiding15cairn_2dmeasure3src4core13b__unit__defsN5tupleS3533], 7);
  var _M0FP410yangyiding15cairn_2dmeasure3src4core11tens__power = new _M0TPB5ArrayGdE([1, 10, 100, 1000, 10000, 100000, 1000000, 10000000, 100000000, 1000000000, 10000000000, 100000000000, 1e+012, 1e+013, 1e+014, 1e+015, 1e+016, 1e+017, 1e+018, 1e+019, 1e+020, 1e+021, 1e+022], 23);
  var _M0FP410yangyiding15cairn_2dmeasure3src4core24b__solver__refine__scale = 100000000000000n;
  var _M0FP410yangyiding15cairn_2dmeasure3src4core21b__solver__sep__scale = 1000000000000n;
  var _M0FP410yangyiding15cairn_2dmeasure3src4core13i64__add__ovfN2mxS4727 = 9223372036854775807n;
  var _M0FP410yangyiding15cairn_2dmeasure3src4core13i64__add__ovfN2mnS4728 = 9223372036854775808n;
  var _M0FP410yangyiding15cairn_2dmeasure3src4core13i64__mul__ovfN2mnS4731 = 9223372036854775808n;
  var _M0FP410yangyiding15cairn_2dmeasure3src4core13i64__mul__ovfN2mxS4732 = 9223372036854775807n;
  var _M0FP410yangyiding15cairn_2dmeasure3src4core13i64__sub__ovfN2mxS4750 = 9223372036854775807n;
  var _M0FP410yangyiding15cairn_2dmeasure3src4core13i64__sub__ovfN2mnS4751 = 9223372036854775808n;
  var _M0FPC28internal7strconv17parse__scientificN8exp__numS2598 = 0n;
  var _M0FPB4seed = _M0FPB12random__seed();
  var _M0FP410yangyiding15cairn_2dmeasure3src4core21b__formula__signatureN6recordS4590 = new _M0TPC16string10StringView(", ", 0, 2);
  var _M0FP410yangyiding15cairn_2dmeasure3src4core23b__pow__double__checkedN6constrS3593 = new _M0DTPC16option6OptionGdE4Some(1);
  var _M0FP410yangyiding15cairn_2dmeasure3src4core12unit__factorN6constrS3601 = new _M0DTPB6ResultGdsE3Err("单位换算倍率不是有限实数");
  var _M0FP410yangyiding15cairn_2dmeasure3src4core12unit__factorN6constrS3602 = new _M0DTPB6ResultGdsE3Err("单位换算倍率不是有限正数");
  var _M0FP410yangyiding15cairn_2dmeasure3src4core13unit__displayN6recordS3640 = new _M0TPC16string10StringView("*", 0, 1);
  var _M0FP410yangyiding15cairn_2dmeasure3src4core12parse__cellsN6constrS4540 = new _M0DTPB6ResultGRPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core9CellInputEsE3Err("字段 cells 必须是数组");
  var _M0FP410yangyiding15cairn_2dmeasure3src4core12parse__cellsN6constrS4541 = new _M0DTPB6ResultGRPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core9CellInputEsE3Err("请求缺少字段 cells(应为数组)");
  var _M0FP410yangyiding15cairn_2dmeasure3src4core23parse__unit__power__optN6constrS3922 = new _M0DTPB6ResultGiRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(1);
  var _M0FP410yangyiding15cairn_2dmeasure3src4core14reserved__kindN6constrS4407 = "内置";
  var _M0FP410yangyiding15cairn_2dmeasure3src4core6m__cosN6constrS5085 = new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasuresE3Err("量纲错误:cos 只接受无量纲数(弧度)");
  var _M0FP410yangyiding15cairn_2dmeasure3src4core6m__cosN6constrS5086 = new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasuresE3Err("数值溢出:cos 的结果不是有限实数");
  var _M0FP410yangyiding15cairn_2dmeasure3src4core6m__cosN6constrS5087 = new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasuresE3Err("数值溢出:不确定度不是有限实数");
  var _M0FP410yangyiding15cairn_2dmeasure3src4core13b__sqrt__unitN6constrS5137 = new _M0DTPB6ResultGRPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core8UnitAtomEsE3Err("单位指数溢出:平方根的量纲超出表示范围");
  var _M0FP410yangyiding15cairn_2dmeasure3src4core7m__sqrtN6constrS5155 = new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasuresE3Err("量纲错误:平方根要求各量纲指数均为偶数");
  var _M0FP410yangyiding15cairn_2dmeasure3src4core7m__sqrtN6constrS5156 = new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasuresE3Err("定义域错误:负数不能开平方");
  var _M0FP410yangyiding15cairn_2dmeasure3src4core7m__sqrtN6constrS5157 = new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasuresE3Err("定义域错误:在 0 处开方不可导,无法传播不确定度");
  var _M0FP410yangyiding15cairn_2dmeasure3src4core7m__sqrtN6constrS5158 = new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasuresE3Err("数值溢出:平方根导数不是有限实数");
  var _M0FP410yangyiding15cairn_2dmeasure3src4core7m__sqrtN6constrS5159 = new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasuresE3Err("数值溢出:不确定度不是有限实数");
  var _M0FP410yangyiding15cairn_2dmeasure3src4core6m__sinN6constrS5111 = new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasuresE3Err("量纲错误:sin 只接受无量纲数(弧度)");
  var _M0FP410yangyiding15cairn_2dmeasure3src4core6m__sinN6constrS5112 = new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasuresE3Err("数值溢出:sin 的结果不是有限实数");
  var _M0FP410yangyiding15cairn_2dmeasure3src4core6m__sinN6constrS5113 = new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasuresE3Err("数值溢出:不确定度不是有限实数");
  var _M0FP410yangyiding15cairn_2dmeasure3src4core9poly__mulN6constrS5300 = new _M0DTPB6ResultGRPB5ArrayGdEsE3Err("多项式次数过高");
  var _M0FP410yangyiding15cairn_2dmeasure3src4core9poly__mulN6constrS5301 = new _M0DTPB6ResultGRPB5ArrayGdEsE3Err("多项式系数非有限");
  var _M0FP410yangyiding15cairn_2dmeasure3src4core18solve__real__rootsN6constrS5519 = new _M0DTP410yangyiding15cairn_2dmeasure3src4core11SolveResult6SRFail("系数尺度过大,数值病态,超出求解范围");
  var _M0FP410yangyiding15cairn_2dmeasure3src4core18solve__real__rootsN6constrS5520 = new _M0DTP410yangyiding15cairn_2dmeasure3src4core11SolveResult6SRFail("求解内部错误:Sturm 计数为负");
  var _M0FP410yangyiding15cairn_2dmeasure3src4core18solve__real__rootsN6constrS5521 = new _M0DTP410yangyiding15cairn_2dmeasure3src4core11SolveResult6SRFail("求解迭代超限:无法在步数上限内隔离全部实根");
  var _M0FP410yangyiding15cairn_2dmeasure3src4core18solve__real__rootsN6constrS5522 = new _M0DTP410yangyiding15cairn_2dmeasure3src4core11SolveResult6SRFail("存在无法区分的近根(相对间隔过小),无法可靠列出互异实根");
  var _M0FP410yangyiding15cairn_2dmeasure3src4core18solve__real__rootsN6constrS5523 = new _M0DTP410yangyiding15cairn_2dmeasure3src4core11SolveResult6SRFail("求解内部错误:隔离出的实根数与 Sturm 计数不一致");
  var _M0FP410yangyiding15cairn_2dmeasure3src4core18solve__real__rootsN6constrS5524 = new _M0DTP410yangyiding15cairn_2dmeasure3src4core11SolveResult6SRFail("求解迭代超限:根的精化步数超过上限");
  var _M0FP410yangyiding15cairn_2dmeasure3src4core18solve__real__rootsN6constrS5525 = new _M0DTP410yangyiding15cairn_2dmeasure3src4core11SolveResult6SRFail("根超出双精度可表示范围,无法返回有限实数");
  var _M0FP410yangyiding15cairn_2dmeasure3src4core18solve__real__rootsN6constrS5526 = new _M0DTP410yangyiding15cairn_2dmeasure3src4core11SolveResult6SRFail("病态:代回验证时数值溢出,无法确认根");
  var _M0FP410yangyiding15cairn_2dmeasure3src4core14unit__dim__keyN6recordS3629 = new _M0TPC16string10StringView(" ", 0, 1);
  var _M0FP410yangyiding15cairn_2dmeasure3src4core11b__add__subN6constrS4783 = new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasuresE3Err("数值溢出:加减结果不是有限实数");
  var _M0FP410yangyiding15cairn_2dmeasure3src4core11b__add__subN6constrS4784 = new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasuresE3Err("数值溢出:不确定度不是有限实数");
  var _M0FP410yangyiding15cairn_2dmeasure3src4core6m__divN6constrS4834 = new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasuresE3Err("除零");
  var _M0FP410yangyiding15cairn_2dmeasure3src4core6m__divN6constrS4835 = new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasuresE3Err("数值溢出:除法结果不是有限实数");
  var _M0FP410yangyiding15cairn_2dmeasure3src4core6m__divN6constrS4836 = new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasuresE3Err("数值溢出:除数的倒数不是有限实数");
  var _M0FP410yangyiding15cairn_2dmeasure3src4core6m__divN6constrS4837 = new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasuresE3Err("数值溢出:不确定度不是有限实数");
  var _M0MPC16string10StringView4findN6constrS959 = 0;
  var _M0FP410yangyiding15cairn_2dmeasure3src4core13measure__makeN6constrS3743 = new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasuresE3Err("数值溢出:测量中心值不是有限实数");
  var _M0FP410yangyiding15cairn_2dmeasure3src4core13measure__makeN6constrS3744 = new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasuresE3Err("数值溢出:不确定度不是有限实数");
  var _M0FP410yangyiding15cairn_2dmeasure3src4core13measure__makeN6constrS3745 = new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasuresE3Err("不确定度不能为负");
  var _M0FP410yangyiding15cairn_2dmeasure3src4core13measure__makeN6constrS3746 = new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasuresE3Err("数值溢出:换算到规范单位后中心值不是有限实数");
  var _M0FP410yangyiding15cairn_2dmeasure3src4core13measure__makeN6constrS3747 = new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasuresE3Err("数值溢出:换算到规范单位后不确定度不是有限实数");
  var _M0FP410yangyiding15cairn_2dmeasure3src4core11m__pow__intN6constrS4891 = new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasuresE3Err("除零");
  var _M0FP410yangyiding15cairn_2dmeasure3src4core11m__pow__intN6constrS4892 = new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasuresE3Err("数值溢出:幂运算结果不是有限实数");
  var _M0FP410yangyiding15cairn_2dmeasure3src4core11m__pow__intN6constrS4893 = new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasuresE3Err("数值溢出:幂运算结果不是有限实数");
  var _M0FP410yangyiding15cairn_2dmeasure3src4core11m__pow__intN6constrS4894 = new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasuresE3Err("数值溢出:不确定度不是有限实数");
  var _M0FP410yangyiding15cairn_2dmeasure3src4core14measure__binopN6recordS4939 = new _M0TPC16string10StringView("量纲", 0, 2);
  var _M0FP410yangyiding15cairn_2dmeasure3src4core14measure__binopN6recordS4940 = new _M0TPC16string10StringView("单位", 0, 2);
  var _M0FP410yangyiding15cairn_2dmeasure3src4core6d__powN6constrS4709 = new _M0DTPB6ResultGdsE2Ok(0);
  var _M0FP410yangyiding15cairn_2dmeasure3src4core6d__powN6constrS4710 = new _M0DTPB6ResultGdsE2Ok(1);
  var _M0FP410yangyiding15cairn_2dmeasure3src4core6d__powN6constrS4711 = new _M0DTPB6ResultGdsE3Err("除零");
  var _M0FP410yangyiding15cairn_2dmeasure3src4core6d__powN6constrS4712 = new _M0DTPB6ResultGdsE2Ok(1);
  var _M0FP410yangyiding15cairn_2dmeasure3src4core6d__powN6constrS4713 = new _M0DTPB6ResultGdsE3Err("负数不能开非整数次幂");
  var _M0FP410yangyiding15cairn_2dmeasure3src4core8i64__powN6constrS4741 = new _M0DTPB6ResultGlsE3Err("整数幂指数不能为负");
  var _M0FP410yangyiding15cairn_2dmeasure3src4core8i64__powN6constrS4742 = new _M0DTPB6ResultGlsE3Err("整数溢出");
  var _M0FP410yangyiding15cairn_2dmeasure3src4core8i64__powN6constrS4743 = new _M0DTPB6ResultGlsE3Err("整数溢出");
  var _M0FP410yangyiding15cairn_2dmeasure3src4core16eval__body__stmtN6constrS5853 = new _M0DTP410yangyiding15cairn_2dmeasure3src4core5Value4VInt(0n);
  var _M0MPC16string6String4trimN6recordS1405 = new _M0TPC16string10StringView("\t\n\r ", 0, 4);
  var _M0FP410yangyiding15cairn_2dmeasure3src4core18parse__unit__atomsN6constrS3977 = new _M0DTPB6ResultGRPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core8UnitAtomEsE3Err("单位名不能带形参标记");
  var _M0FP410yangyiding15cairn_2dmeasure3src4core18parse__unit__atomsN6constrS3978 = new _M0DTPB6ResultGRPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core8UnitAtomEsE3Err("单位表达式有多余的内容,如 g/cm^3");
  var _M0FP410yangyiding15cairn_2dmeasure3src4core18parse__unit__atomsN6constrS3979 = new _M0DTPB6ResultGRPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core8UnitAtomEsE3Err("单位需要从单位名开始,如 g/cm^3");
  var _M0FP410yangyiding15cairn_2dmeasure3src4core17unit__error__codeN6recordS4000 = new _M0TPC16string10StringView("未知", 0, 2);
  var _M0FP410yangyiding15cairn_2dmeasure3src4core17unit__error__codeN6recordS4001 = new _M0TPC16string10StringView("单位名", 0, 3);
  var _M0FP410yangyiding15cairn_2dmeasure3src4core17unit__error__codeN6recordS4002 = new _M0TPC16string10StringView("量纲", 0, 2);
  var _M0FP410yangyiding15cairn_2dmeasure3src4core10m__convertN6constrS3720 = new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasuresE3Err("单位换算倍率无效");
  var _M0FP410yangyiding15cairn_2dmeasure3src4core17latex__of__sourceN6constrS4530 = new _M0DTPB6ResultGsRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok("");
  function _M0MPC16string10StringView12unsafe__view(self, start, end) {
    return new _M0TPC16string10StringView(self.str, self.start + start | 0, self.start + end | 0);
  }
  function _M0FPB13consume4__acc(acc, input) {
    const _p = (acc >>> 0) + ((Math.imul(input, -1028477379) | 0) >>> 0) | 0;
    return Math.imul(_p << 17 | (_p >>> 15 | 0), 668265263) | 0;
  }
  function _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGORP410yangyiding15cairn_2dmeasure3src4core5ValueEE(dst, dst_offset, src, src_offset, len) {
    if (dst === src && dst_offset < src_offset) {
      let _tmp = 0;
      while (true) {
        const i = _tmp;
        if (i < len) {
          const _tmp$2 = dst_offset + i | 0;
          const _tmp$3 = src_offset + i | 0;
          if (_tmp$2 >>> 0 < dst.length) {
            dst[_tmp$2] = _tmp$3 >>> 0 < src.length ? src[_tmp$3] : $oob();
          } else {
            $oob();
          }
          _tmp = i + 1 | 0;
          continue;
        } else {
          return;
        }
      }
    } else {
      let _tmp = len - 1 | 0;
      let _tmp$2 = len > 0;
      while (true) {
        const i = _tmp;
        const _more = _tmp$2;
        if (_more) {
          const _tmp$3 = dst_offset + i | 0;
          const _tmp$4 = src_offset + i | 0;
          if (_tmp$3 >>> 0 < dst.length) {
            dst[_tmp$3] = _tmp$4 >>> 0 < src.length ? src[_tmp$4] : $oob();
          } else {
            $oob();
          }
          _tmp = i - 1 | 0;
          _tmp$2 = i > 0;
          continue;
        } else {
          return;
        }
      }
    }
  }
  function _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGcEE(dst, dst_offset, src, src_offset, len) {
    if (dst === src && dst_offset < src_offset) {
      let _tmp = 0;
      while (true) {
        const i = _tmp;
        if (i < len) {
          const _tmp$2 = dst_offset + i | 0;
          const _tmp$3 = src_offset + i | 0;
          if (_tmp$2 >>> 0 < dst.length) {
            dst[_tmp$2] = _tmp$3 >>> 0 < src.length ? src[_tmp$3] : $oob();
          } else {
            $oob();
          }
          _tmp = i + 1 | 0;
          continue;
        } else {
          return;
        }
      }
    } else {
      let _tmp = len - 1 | 0;
      let _tmp$2 = len > 0;
      while (true) {
        const i = _tmp;
        const _more = _tmp$2;
        if (_more) {
          const _tmp$3 = dst_offset + i | 0;
          const _tmp$4 = src_offset + i | 0;
          if (_tmp$3 >>> 0 < dst.length) {
            dst[_tmp$3] = _tmp$4 >>> 0 < src.length ? src[_tmp$4] : $oob();
          } else {
            $oob();
          }
          _tmp = i - 1 | 0;
          _tmp$2 = i > 0;
          continue;
        } else {
          return;
        }
      }
    }
  }
  function _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGUsdEEE(dst, dst_offset, src, src_offset, len) {
    if (dst === src && dst_offset < src_offset) {
      let _tmp = 0;
      while (true) {
        const i = _tmp;
        if (i < len) {
          const _tmp$2 = dst_offset + i | 0;
          const _tmp$3 = src_offset + i | 0;
          if (_tmp$2 >>> 0 < dst.length) {
            dst[_tmp$2] = _tmp$3 >>> 0 < src.length ? src[_tmp$3] : $oob();
          } else {
            $oob();
          }
          _tmp = i + 1 | 0;
          continue;
        } else {
          return;
        }
      }
    } else {
      let _tmp = len - 1 | 0;
      let _tmp$2 = len > 0;
      while (true) {
        const i = _tmp;
        const _more = _tmp$2;
        if (_more) {
          const _tmp$3 = dst_offset + i | 0;
          const _tmp$4 = src_offset + i | 0;
          if (_tmp$3 >>> 0 < dst.length) {
            dst[_tmp$3] = _tmp$4 >>> 0 < src.length ? src[_tmp$4] : $oob();
          } else {
            $oob();
          }
          _tmp = i - 1 | 0;
          _tmp$2 = i > 0;
          continue;
        } else {
          return;
        }
      }
    }
  }
  function _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGdEE(dst, dst_offset, src, src_offset, len) {
    if (dst === src && dst_offset < src_offset) {
      let _tmp = 0;
      while (true) {
        const i = _tmp;
        if (i < len) {
          const _tmp$2 = dst_offset + i | 0;
          const _tmp$3 = src_offset + i | 0;
          if (_tmp$2 >>> 0 < dst.length) {
            dst[_tmp$2] = _tmp$3 >>> 0 < src.length ? src[_tmp$3] : $oob();
          } else {
            $oob();
          }
          _tmp = i + 1 | 0;
          continue;
        } else {
          return;
        }
      }
    } else {
      let _tmp = len - 1 | 0;
      let _tmp$2 = len > 0;
      while (true) {
        const i = _tmp;
        const _more = _tmp$2;
        if (_more) {
          const _tmp$3 = dst_offset + i | 0;
          const _tmp$4 = src_offset + i | 0;
          if (_tmp$3 >>> 0 < dst.length) {
            dst[_tmp$3] = _tmp$4 >>> 0 < src.length ? src[_tmp$4] : $oob();
          } else {
            $oob();
          }
          _tmp = i - 1 | 0;
          _tmp$2 = i > 0;
          continue;
        } else {
          return;
        }
      }
    }
  }
  function _M0MPB18UninitializedArray12unsafe__blitGRPB5ArrayGdEE(dst, dst_offset, src, src_offset, len) {
    _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGUsdEEE(dst, dst_offset, src, src_offset, len);
  }
  function _M0MPB18UninitializedArray12unsafe__blitGRPC16bigint6BigIntE(dst, dst_offset, src, src_offset, len) {
    _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGORP410yangyiding15cairn_2dmeasure3src4core5ValueEE(dst, dst_offset, src, src_offset, len);
  }
  function _M0MPB18UninitializedArray12unsafe__blitGcE(dst, dst_offset, src, src_offset, len) {
    _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGcEE(dst, dst_offset, src, src_offset, len);
  }
  function _M0MPB18UninitializedArray12unsafe__blitGdE(dst, dst_offset, src, src_offset, len) {
    _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGdEE(dst, dst_offset, src, src_offset, len);
  }
  function _M0MPB18UninitializedArray23unsafe__make__and__blitGRPB5ArrayGdEE(src, allocate_len, src_offset, dst_offset, blit_len) {
    const dst = new Array(allocate_len);
    _M0MPB18UninitializedArray12unsafe__blitGRPB5ArrayGdEE(dst, dst_offset, src, src_offset, blit_len);
    return dst;
  }
  function _M0MPB18UninitializedArray23unsafe__make__and__blitGRPC16bigint6BigIntE(src, allocate_len, src_offset, dst_offset, blit_len) {
    const dst = new Array(allocate_len);
    _M0MPB18UninitializedArray12unsafe__blitGRPC16bigint6BigIntE(dst, dst_offset, src, src_offset, blit_len);
    return dst;
  }
  function _M0MPB18UninitializedArray23unsafe__make__and__blitGcE(src, allocate_len, src_offset, dst_offset, blit_len) {
    const dst = new Array(allocate_len);
    _M0MPB18UninitializedArray12unsafe__blitGcE(dst, dst_offset, src, src_offset, blit_len);
    return dst;
  }
  function _M0MPB18UninitializedArray23unsafe__make__and__blitGdE(src, allocate_len, src_offset, dst_offset, blit_len) {
    const dst = new Array(allocate_len);
    _M0MPB18UninitializedArray12unsafe__blitGdE(dst, dst_offset, src, src_offset, blit_len);
    return dst;
  }
  function _M0MPB13StringBuilder13write__objectGRPC16string10StringViewE(self, obj) {
    const _p = { self: self, method_table: _M0FP092moonbitlang_2fcore_2fbuiltin_2fStringBuilder_24as_24_40moonbitlang_2fcore_2fbuiltin_2eLogger };
    _p.method_table.method_2(_p.self, obj);
  }
  function _M0MPB13StringBuilder13write__objectGiE(self, obj) {
    _M0IP016_24default__implPB4Show6outputGiE(obj, { self: self, method_table: _M0FP092moonbitlang_2fcore_2fbuiltin_2fStringBuilder_24as_24_40moonbitlang_2fcore_2fbuiltin_2eLogger });
  }
  function _M0MPB13StringBuilder13write__objectGsE(self, obj) {
    _M0IP016_24default__implPB4Show6outputGsE(obj, { self: self, method_table: _M0FP092moonbitlang_2fcore_2fbuiltin_2fStringBuilder_24as_24_40moonbitlang_2fcore_2fbuiltin_2eLogger });
  }
  function _M0MPB13StringBuilder13write__objectGdE(self, obj) {
    _M0IP016_24default__implPB4Show6outputGdE(obj, { self: self, method_table: _M0FP092moonbitlang_2fcore_2fbuiltin_2fStringBuilder_24as_24_40moonbitlang_2fcore_2fbuiltin_2eLogger });
  }
  function _M0MPB18UninitializedArray23make__and__blit_2einnerGRPB5ArrayGdEE(src, allocate_len, len, src_offset, dst_offset) {
    let _tmp;
    if (allocate_len >= 0) {
      let _tmp$2;
      if (len >= 0) {
        let _tmp$3;
        const _p = src.length;
        if (src_offset >= 0 && src_offset <= (_p - len | 0)) {
          _tmp$3 = dst_offset >= 0 && dst_offset <= (allocate_len - len | 0);
        } else {
          _tmp$3 = false;
        }
        _tmp$2 = _tmp$3;
      } else {
        _tmp$2 = false;
      }
      _tmp = _tmp$2;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      return _M0MPB18UninitializedArray23unsafe__make__and__blitGRPB5ArrayGdEE(src, allocate_len, src_offset, dst_offset, len);
    } else {
      const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
      const _p = "bounds check failed: allocate_len = ";
      _string_builder.val = `${_string_builder.val}${_p}`;
      _M0MPB13StringBuilder13write__objectGiE(_string_builder, allocate_len);
      const _p$2 = ", src_offset = ";
      _string_builder.val = `${_string_builder.val}${_p$2}`;
      _M0MPB13StringBuilder13write__objectGiE(_string_builder, src_offset);
      const _p$3 = ", dst_offset = ";
      _string_builder.val = `${_string_builder.val}${_p$3}`;
      _M0MPB13StringBuilder13write__objectGiE(_string_builder, dst_offset);
      const _p$4 = ", len = ";
      _string_builder.val = `${_string_builder.val}${_p$4}`;
      _M0MPB13StringBuilder13write__objectGiE(_string_builder, len);
      const _p$5 = ", src.length = ";
      _string_builder.val = `${_string_builder.val}${_p$5}`;
      _M0MPB13StringBuilder13write__objectGiE(_string_builder, src.length);
      return $panic(_string_builder.val);
    }
  }
  function _M0MPB18UninitializedArray23make__and__blit_2einnerGRPC16bigint6BigIntE(src, allocate_len, len, src_offset, dst_offset) {
    let _tmp;
    if (allocate_len >= 0) {
      let _tmp$2;
      if (len >= 0) {
        let _tmp$3;
        const _p = src.length;
        if (src_offset >= 0 && src_offset <= (_p - len | 0)) {
          _tmp$3 = dst_offset >= 0 && dst_offset <= (allocate_len - len | 0);
        } else {
          _tmp$3 = false;
        }
        _tmp$2 = _tmp$3;
      } else {
        _tmp$2 = false;
      }
      _tmp = _tmp$2;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      return _M0MPB18UninitializedArray23unsafe__make__and__blitGRPC16bigint6BigIntE(src, allocate_len, src_offset, dst_offset, len);
    } else {
      const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
      const _p = "bounds check failed: allocate_len = ";
      _string_builder.val = `${_string_builder.val}${_p}`;
      _M0MPB13StringBuilder13write__objectGiE(_string_builder, allocate_len);
      const _p$2 = ", src_offset = ";
      _string_builder.val = `${_string_builder.val}${_p$2}`;
      _M0MPB13StringBuilder13write__objectGiE(_string_builder, src_offset);
      const _p$3 = ", dst_offset = ";
      _string_builder.val = `${_string_builder.val}${_p$3}`;
      _M0MPB13StringBuilder13write__objectGiE(_string_builder, dst_offset);
      const _p$4 = ", len = ";
      _string_builder.val = `${_string_builder.val}${_p$4}`;
      _M0MPB13StringBuilder13write__objectGiE(_string_builder, len);
      const _p$5 = ", src.length = ";
      _string_builder.val = `${_string_builder.val}${_p$5}`;
      _M0MPB13StringBuilder13write__objectGiE(_string_builder, src.length);
      return $panic(_string_builder.val);
    }
  }
  function _M0MPB18UninitializedArray23make__and__blit_2einnerGcE(src, allocate_len, len, src_offset, dst_offset) {
    let _tmp;
    if (allocate_len >= 0) {
      let _tmp$2;
      if (len >= 0) {
        let _tmp$3;
        const _p = src.length;
        if (src_offset >= 0 && src_offset <= (_p - len | 0)) {
          _tmp$3 = dst_offset >= 0 && dst_offset <= (allocate_len - len | 0);
        } else {
          _tmp$3 = false;
        }
        _tmp$2 = _tmp$3;
      } else {
        _tmp$2 = false;
      }
      _tmp = _tmp$2;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      return _M0MPB18UninitializedArray23unsafe__make__and__blitGcE(src, allocate_len, src_offset, dst_offset, len);
    } else {
      const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
      const _p = "bounds check failed: allocate_len = ";
      _string_builder.val = `${_string_builder.val}${_p}`;
      _M0MPB13StringBuilder13write__objectGiE(_string_builder, allocate_len);
      const _p$2 = ", src_offset = ";
      _string_builder.val = `${_string_builder.val}${_p$2}`;
      _M0MPB13StringBuilder13write__objectGiE(_string_builder, src_offset);
      const _p$3 = ", dst_offset = ";
      _string_builder.val = `${_string_builder.val}${_p$3}`;
      _M0MPB13StringBuilder13write__objectGiE(_string_builder, dst_offset);
      const _p$4 = ", len = ";
      _string_builder.val = `${_string_builder.val}${_p$4}`;
      _M0MPB13StringBuilder13write__objectGiE(_string_builder, len);
      const _p$5 = ", src.length = ";
      _string_builder.val = `${_string_builder.val}${_p$5}`;
      _M0MPB13StringBuilder13write__objectGiE(_string_builder, src.length);
      return $panic(_string_builder.val);
    }
  }
  function _M0MPB18UninitializedArray23make__and__blit_2einnerGdE(src, allocate_len, len, src_offset, dst_offset) {
    let _tmp;
    if (allocate_len >= 0) {
      let _tmp$2;
      if (len >= 0) {
        let _tmp$3;
        const _p = src.length;
        if (src_offset >= 0 && src_offset <= (_p - len | 0)) {
          _tmp$3 = dst_offset >= 0 && dst_offset <= (allocate_len - len | 0);
        } else {
          _tmp$3 = false;
        }
        _tmp$2 = _tmp$3;
      } else {
        _tmp$2 = false;
      }
      _tmp = _tmp$2;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      return _M0MPB18UninitializedArray23unsafe__make__and__blitGdE(src, allocate_len, src_offset, dst_offset, len);
    } else {
      const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
      const _p = "bounds check failed: allocate_len = ";
      _string_builder.val = `${_string_builder.val}${_p}`;
      _M0MPB13StringBuilder13write__objectGiE(_string_builder, allocate_len);
      const _p$2 = ", src_offset = ";
      _string_builder.val = `${_string_builder.val}${_p$2}`;
      _M0MPB13StringBuilder13write__objectGiE(_string_builder, src_offset);
      const _p$3 = ", dst_offset = ";
      _string_builder.val = `${_string_builder.val}${_p$3}`;
      _M0MPB13StringBuilder13write__objectGiE(_string_builder, dst_offset);
      const _p$4 = ", len = ";
      _string_builder.val = `${_string_builder.val}${_p$4}`;
      _M0MPB13StringBuilder13write__objectGiE(_string_builder, len);
      const _p$5 = ", src.length = ";
      _string_builder.val = `${_string_builder.val}${_p$5}`;
      _M0MPB13StringBuilder13write__objectGiE(_string_builder, src.length);
      return $panic(_string_builder.val);
    }
  }
  function _M0MPB13StringBuilder21StringBuilder_2einner(capacity) {
    return capacity >= 0 ? new _M0TPB13StringBuilder("") : $panic("capacity must be non-negative");
  }
  function _M0IPB13StringBuilderPB6Logger11write__char(self, ch) {
    self.val = `${self.val}${String.fromCodePoint(ch)}`;
  }
  function _M0IPB13StringBuilderPB6Logger13write__string(self, str) {
    self.val = `${self.val}${str}`;
  }
  function _M0FPB32code__point__of__surrogate__pair(leading, trailing) {
    return (((Math.imul(leading - 55296 | 0, 1024) | 0) + trailing | 0) - 56320 | 0) + 65536 | 0;
  }
  function _M0MPC16string6String16unsafe__char__at(self, index) {
    const c1 = self.charCodeAt(index);
    if (c1 >= 55296 && c1 <= 56319) {
      const c2 = self.charCodeAt(index + 1 | 0);
      return _M0FPB32code__point__of__surrogate__pair(c1, c2);
    } else {
      return c1;
    }
  }
  function _M0MPC14byte4Byte7to__hexN14to__hex__digitS684(i) {
    if (i < 10) {
      const _p = (i + 48 | 0) & 255;
      return _p;
    } else {
      const _p = (i + 97 | 0) & 255;
      const _p$2 = (_p - 10 | 0) & 255;
      return _p$2;
    }
  }
  function _M0MPC14byte4Byte7to__hex(b) {
    const _self = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    _M0IPB13StringBuilderPB6Logger11write__char(_self, _M0MPC14byte4Byte7to__hexN14to__hex__digitS684((b / 16 | 0) & 255));
    _M0IPB13StringBuilderPB6Logger11write__char(_self, _M0MPC14byte4Byte7to__hexN14to__hex__digitS684((b % 16 | 0) & 255));
    const _p = _self;
    return _p.val;
  }
  function _M0MPC16string6String26unsafe__clamp__end__offset(self, base, lo, end_bound, end) {
    const rel_lo = lo - base | 0;
    const len = end_bound - base | 0;
    if (end <= rel_lo) {
      return lo;
    } else {
      if (end >= len) {
        return end_bound;
      } else {
        const pos = base + end | 0;
        let _tmp;
        const _p = self.charCodeAt(pos);
        if (_p >= 56320 && _p <= 57343) {
          const _p$2 = self.charCodeAt(pos - 1 | 0);
          _tmp = _p$2 >= 55296 && _p$2 <= 56319;
        } else {
          _tmp = false;
        }
        if (_tmp) {
          return pos - 1 | 0;
        } else {
          return pos;
        }
      }
    }
  }
  function _M0MPC16string6String28unsafe__clamp__start__offset(self, base, end_bound, start) {
    const len = end_bound - base | 0;
    if (start <= 0) {
      return base;
    } else {
      if (start >= len) {
        return end_bound;
      } else {
        const pos = base + start | 0;
        let _tmp;
        const _p = self.charCodeAt(pos);
        if (_p >= 56320 && _p <= 57343) {
          const _p$2 = self.charCodeAt(pos - 1 | 0);
          _tmp = _p$2 >= 55296 && _p$2 <= 56319;
        } else {
          _tmp = false;
        }
        if (_tmp) {
          return pos + 1 | 0;
        } else {
          return pos;
        }
      }
    }
  }
  function _M0MPC16uint646UInt647mul__hi(self, other) {
    const a_lo = BigInt.asUintN(64, self & _M0MPC16uint646UInt647mul__hiN4maskS703);
    const a_hi = BigInt.asUintN(64, BigInt.asUintN(64, self) >> BigInt(32 & 63));
    const b_lo = BigInt.asUintN(64, other & _M0MPC16uint646UInt647mul__hiN4maskS703);
    const b_hi = BigInt.asUintN(64, BigInt.asUintN(64, other) >> BigInt(32 & 63));
    const x = BigInt.asUintN(64, a_lo * b_lo);
    const y = BigInt.asUintN(64, BigInt.asUintN(64, a_hi * b_lo) + BigInt.asUintN(64, BigInt.asUintN(64, x) >> BigInt(32 & 63)));
    const z = BigInt.asUintN(64, BigInt.asUintN(64, a_lo * b_hi) + BigInt.asUintN(64, y & _M0MPC16uint646UInt647mul__hiN4maskS703));
    return BigInt.asUintN(64, BigInt.asUintN(64, BigInt.asUintN(64, a_hi * b_hi) + BigInt.asUintN(64, BigInt.asUintN(64, y) >> BigInt(32 & 63))) + BigInt.asUintN(64, BigInt.asUintN(64, z) >> BigInt(32 & 63)));
  }
  function _M0FPB14avalanche__acc(acc) {
    let acc$2 = acc;
    acc$2 = acc$2 ^ (acc$2 >>> 15 | 0);
    acc$2 = Math.imul(acc$2, -2048144777) | 0;
    acc$2 = acc$2 ^ (acc$2 >>> 13 | 0);
    acc$2 = Math.imul(acc$2, -1028477379) | 0;
    acc$2 = acc$2 ^ (acc$2 >>> 16 | 0);
    return acc$2;
  }
  function _M0FPB13finalize__acc(acc) {
    return _M0FPB14avalanche__acc(acc);
  }
  function _M0IP016_24default__implPB6Logger28write__string__interpolationGRPB13StringBuilderE(self, show) {
    show.method_table.method_0(show.self, { self: self, method_table: _M0FP092moonbitlang_2fcore_2fbuiltin_2fStringBuilder_24as_24_40moonbitlang_2fcore_2fbuiltin_2eLogger });
  }
  function _M0IP016_24default__implPB6Logger5writeGRPB13StringBuilderE(self, show) {
    show.method_table.method_0(show.self, { self: self, method_table: _M0FP092moonbitlang_2fcore_2fbuiltin_2fStringBuilder_24as_24_40moonbitlang_2fcore_2fbuiltin_2eLogger });
  }
  function _M0IP016_24default__implPB6Logger16write__substringGRPB13StringBuilderE(self, value, start, len) {
    const _bind = start + len | 0;
    const _bind$2 = value.length;
    const _bind$3 = _M0MPC16string6String28unsafe__clamp__start__offset(value, 0, _bind$2, start);
    const _bind$4 = _M0MPC16string6String26unsafe__clamp__end__offset(value, 0, _bind$3, _bind$2, _bind);
    _M0IPB13StringBuilderPB6Logger11write__view(self, new _M0TPC16string10StringView(value, _bind$3, _bind$4));
  }
  function _M0IP016_24default__implPB4Show6outputGiE(self, logger) {
    logger.method_table.method_0(logger.self, _M0IPC13int3IntPB4Show10to__string(self));
  }
  function _M0IP016_24default__implPB4Show6outputGsE(self, logger) {
    logger.method_table.method_0(logger.self, self);
  }
  function _M0IP016_24default__implPB4Show6outputGdE(self, logger) {
    logger.method_table.method_0(logger.self, _M0IPC16double6DoublePB4Show10to__string(self));
  }
  function _M0MPB4Iter4nextGUsRPC14json4JsonEE(self) {
    const _func = self.f;
    const result = _func();
    const _bind = self.size_hint;
    if (result === undefined) {
      self.size_hint = _M0MPB4Iter4nextN6constrS742GUsRPC14json4JsonEE;
    } else {
      if (_bind === undefined) {
      } else {
        const _Some = _bind;
        const _n = _Some;
        self.size_hint = _n > 0 ? _n - 1 | 0 : _M0MPB4Iter4nextN6constrS741GUsRPC14json4JsonEE;
      }
    }
    return result;
  }
  function _M0MPC13int3Int18to__string_2einner(self, radix) {
    return _M0FPB19int__to__string__js(self, radix);
  }
  function _M0MPC15int645Int6418to__string_2einner(self, radix) {
    return _M0FPB21int64__to__string__js(self, radix);
  }
  function _M0MPB4Iter4IterGUsRPC14json4JsonEE(f, size_hint) {
    let size_hint$2;
    if (size_hint === undefined) {
      size_hint$2 = undefined;
    } else {
      const _Some = size_hint;
      const _n = _Some;
      size_hint$2 = _n > 0 ? _n : _M0MPB4Iter4IterN6constrS769GUsRPC14json4JsonEE;
    }
    return new _M0TPB4IterGUsRPC14json4JsonEE(f, size_hint$2);
  }
  function _M0MPC16string10StringView11code__units(self) {
    const _p = self.str.length;
    let _bind;
    if (_p <= 0) {
      _bind = [];
    } else {
      const _p$2 = $make_array_len_and_init(_p, self.str.charCodeAt(0));
      let _tmp = 1;
      while (true) {
        const _p$3 = _tmp;
        if (_p$3 < _p) {
          if (_p$3 >>> 0 < _p$2.length) {
            _p$2[_p$3] = self.str.charCodeAt(_p$3);
          } else {
            $oob();
          }
          _tmp = _p$3 + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      _bind = _p$2;
    }
    const _bind$2 = self.start;
    const _bind$3 = self.end;
    const _bind$4 = _bind.length;
    const _bind$5 = _bind$2 < 0 ? 0 : _bind$2 > _bind$4 ? _bind$4 : _bind$2;
    const _bind$6 = _bind$3 < 0 ? 0 : _bind$3 > _bind$4 ? _bind$4 : _bind$3;
    return new _M0TPB9ArrayViewGkE(_bind, _bind$5, _bind$6 > _bind$5 ? _bind$6 : _bind$5);
  }
  function _M0MPC16string10StringView9to__owned(self) {
    return self.str.substring(self.start, self.end);
  }
  function _M0MPC16string6String28unsafe__exact__start__offset(self, base, end_bound, start) {
    const len = end_bound - base | 0;
    if (start >= 0 && start <= len) {
      const pos = base + start | 0;
      if (start > 0 && start < len) {
        const _p = self.charCodeAt(pos);
        if (!(_p >= 56320 && _p <= 57343)) {
        } else {
          $panic();
        }
      }
      return pos;
    } else {
      return $panic();
    }
  }
  function _M0MPC16string6String26unsafe__exact__end__offset(self, base, lo, end_bound, end) {
    const rel_lo = lo - base | 0;
    const len = end_bound - base | 0;
    if (end >= rel_lo && end <= len) {
      const pos = base + end | 0;
      if (end > rel_lo && end < len) {
        const _p = self.charCodeAt(pos);
        if (!(_p >= 56320 && _p <= 57343)) {
        } else {
          $panic();
        }
      }
      return pos;
    } else {
      return $panic();
    }
  }
  function _M0MPC16string6String24char__length__ge_2einner(self, len, start, end) {
    let end$2;
    if (end === undefined) {
      end$2 = self.length;
    } else {
      const _Some = end;
      end$2 = _Some;
    }
    let _tmp = start;
    let _tmp$2 = 0;
    while (true) {
      const index = _tmp;
      const count = _tmp$2;
      if (index < end$2 && count < len) {
        const c1 = self.charCodeAt(index);
        if (c1 >= 55296 && c1 <= 56319 && (index + 1 | 0) < end$2) {
          const c2 = self.charCodeAt(index + 1 | 0);
          if (c2 >= 56320 && c2 <= 57343) {
            _tmp = index + 2 | 0;
            _tmp$2 = count + 1 | 0;
            continue;
          } else {
            $panic("invalid surrogate pair");
          }
        }
        _tmp = index + 1 | 0;
        _tmp$2 = count + 1 | 0;
        continue;
      } else {
        return count >= len;
      }
    }
  }
  function _M0MPC16string6String31offset__of__nth__char__backward(self, n, start_offset, end_offset) {
    let _tmp = end_offset;
    let _tmp$2 = 0;
    while (true) {
      const utf16_offset = _tmp;
      const char_count = _tmp$2;
      if ((utf16_offset - 1 | 0) >= start_offset && char_count < n) {
        const c = self.charCodeAt(utf16_offset - 1 | 0);
        if (c >= 56320 && c <= 57343) {
          _tmp = utf16_offset - 2 | 0;
          _tmp$2 = char_count + 1 | 0;
          continue;
        } else {
          _tmp = utf16_offset - 1 | 0;
          _tmp$2 = char_count + 1 | 0;
          continue;
        }
      } else {
        return char_count < n || utf16_offset < start_offset ? undefined : utf16_offset;
      }
    }
  }
  function _M0MPC16string6String30offset__of__nth__char__forward(self, n, start_offset, end_offset) {
    if (start_offset >= 0 && start_offset <= end_offset) {
      let _tmp = start_offset;
      let _tmp$2 = 0;
      while (true) {
        const utf16_offset = _tmp;
        const char_count = _tmp$2;
        if (utf16_offset < end_offset && char_count < n) {
          const c = self.charCodeAt(utf16_offset);
          if (c >= 55296 && c <= 56319) {
            _tmp = utf16_offset + 2 | 0;
            _tmp$2 = char_count + 1 | 0;
            continue;
          } else {
            _tmp = utf16_offset + 1 | 0;
            _tmp$2 = char_count + 1 | 0;
            continue;
          }
        } else {
          return char_count < n || utf16_offset >= end_offset ? undefined : utf16_offset;
        }
      }
    } else {
      return $panic("Invalid start index");
    }
  }
  function _M0MPC16string6String29offset__of__nth__char_2einner(self, i, start, end) {
    let end$2;
    if (end === undefined) {
      end$2 = self.length;
    } else {
      const _Some = end;
      end$2 = _Some;
    }
    return i >= 0 ? _M0MPC16string6String30offset__of__nth__char__forward(self, i, start, end$2) : i < (start - end$2 | 0) ? undefined : _M0MPC16string6String31offset__of__nth__char__backward(self, -i | 0, start, end$2);
  }
  function _M0IPB13StringBuilderPB6Logger11write__view(self, str) {
    self.val = `${self.val}${_M0MPC16string10StringView9to__owned(str)}`;
  }
  function _M0FPB19kmp__failure__table(pattern) {
    const m = pattern.end - pattern.start | 0;
    const table = $make_array_len_and_init(m, 0);
    let k = 0;
    let _tmp = 1;
    while (true) {
      const i = _tmp;
      if (i < m) {
        const c = pattern.str.charCodeAt(pattern.start + i | 0);
        while (true) {
          if (k > 0 && c !== pattern.str.charCodeAt(pattern.start + k | 0)) {
            const _tmp$2 = k - 1 | 0;
            k = _tmp$2 >>> 0 < table.length ? table[_tmp$2] : $oob();
            continue;
          } else {
            break;
          }
        }
        if (c === pattern.str.charCodeAt(pattern.start + k | 0)) {
          k = k + 1 | 0;
        }
        if (i >>> 0 < table.length) {
          table[i] = k;
        } else {
          $oob();
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return table;
  }
  function _M0FPB24find__pattern__kmp__from(target, pattern, start) {
    const n = target.end - target.start | 0;
    const m = pattern.end - pattern.start | 0;
    const table = _M0FPB19kmp__failure__table(pattern);
    let k = 0;
    let _tmp = start;
    while (true) {
      const i = _tmp;
      if (i < n) {
        const c = target.str.charCodeAt(target.start + i | 0);
        while (true) {
          if (k > 0 && c !== pattern.str.charCodeAt(pattern.start + k | 0)) {
            const _tmp$2 = k - 1 | 0;
            k = _tmp$2 >>> 0 < table.length ? table[_tmp$2] : $oob();
            continue;
          } else {
            break;
          }
        }
        if (c === pattern.str.charCodeAt(pattern.start + k | 0)) {
          k = k + 1 | 0;
        }
        if (k === m) {
          return (i - m | 0) + 1 | 0;
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return undefined;
  }
  function _M0FPB36find__two__anchor__candidate__scalar(data, start, candidate_end, first, last_offset, last) {
    let _tmp = start;
    while (true) {
      const pos = _tmp;
      if (pos < candidate_end) {
        if (data.charCodeAt(pos) === first && data.charCodeAt(pos + last_offset | 0) === last) {
          return pos;
        }
        _tmp = pos + 1 | 0;
        continue;
      } else {
        return -1;
      }
    }
  }
  function _M0FPB42find__two__anchor__candidate__from__string(data, start, candidate_end, first, last_offset, last) {
    return _M0FPB36find__two__anchor__candidate__scalar(data, start, candidate_end, first, last_offset, last);
  }
  function _M0FPB21string__ranges__equal(left, left_start, right, right_start, length) {
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < length) {
        if (left.charCodeAt(left_start + i | 0) !== right.charCodeAt(right_start + i | 0)) {
          return false;
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return true;
  }
  function _M0FPB22find__by__two__anchors(target, pattern) {
    const target_len = target.end - target.start | 0;
    const pattern_len = pattern.end - pattern.start | 0;
    const target_start = target.start;
    const pattern_start = pattern.start;
    const last_offset = pattern_len - 1 | 0;
    const candidate_end = ((target_start + target_len | 0) - pattern_len | 0) + 1 | 0;
    const first = pattern.str.charCodeAt(pattern.start);
    const last = pattern.str.charCodeAt(pattern.start + last_offset | 0);
    const middle_len = last_offset - 1 | 0;
    let _tmp = target_start;
    let _tmp$2 = 0;
    while (true) {
      const pos = _tmp;
      const failures = _tmp$2;
      if (pos < candidate_end) {
        const found = _M0FPB42find__two__anchor__candidate__from__string(target.str, pos, candidate_end, first, last_offset, last);
        if (found < 0) {
          return undefined;
        }
        if (_M0FPB21string__ranges__equal(target.str, found + 1 | 0, pattern.str, pattern_start + 1 | 0, middle_len)) {
          return found - target_start | 0;
        }
        const failures$2 = failures + 1 | 0;
        const scanned = found - target_start | 0;
        if (failures$2 > 64 || failures$2 > (4 + (scanned / 8 | 0) | 0)) {
          return _M0FPB24find__pattern__kmp__from(target, pattern, scanned + 1 | 0);
        }
        _tmp = found + 1 | 0;
        _tmp$2 = failures$2;
        continue;
      } else {
        return undefined;
      }
    }
  }
  function _M0FPB13find__pattern(target, pattern) {
    if ((pattern.end - pattern.start | 0) <= 250) {
      const target_start = target.start;
      const pattern_start = pattern.start;
      const found = _M0FPB13js__index__of(target.str, target_start, target_start + (target.end - target.start | 0) | 0, _M0FPB13js__substring(pattern.str, pattern_start, pattern_start + (pattern.end - pattern.start | 0) | 0));
      return found < 0 ? undefined : found - target_start | 0;
    } else {
      return _M0FPB22find__by__two__anchors(target, pattern);
    }
  }
  function _M0FPB24find__code__unit__scalar(data, start, end, code) {
    let _tmp = start;
    while (true) {
      const pos = _tmp;
      if (pos < end) {
        if (data.charCodeAt(pos) === code) {
          return pos;
        }
        _tmp = pos + 1 | 0;
        continue;
      } else {
        return -1;
      }
    }
  }
  function _M0FPB30find__code__unit__from__string(data, start, end, code) {
    return (end - start | 0) <= 8 ? _M0FPB24find__code__unit__scalar(data, start, end, code) : _M0FPB13js__index__of(data, start, end, _M0FPB22js__code__unit__string(code));
  }
  function _M0FPB28find__code__unit__from__view(target, start, end, code) {
    const target_start = target.start;
    const found = _M0FPB30find__code__unit__from__string(target.str, target_start + start | 0, target_start + end | 0, code);
    return found < 0 ? -1 : found - target_start | 0;
  }
  function _M0MPC16string10StringView16find__code__unit(self, code) {
    const found = _M0FPB28find__code__unit__from__view(self, 0, self.end - self.start | 0, code);
    return found < 0 ? undefined : found;
  }
  function _M0MPC16string10StringView4find(self, str) {
    const pattern_len = str.end - str.start | 0;
    switch (pattern_len) {
      case 0: {
        return _M0MPC16string10StringView4findN6constrS959;
      }
      case 1: {
        return _M0MPC16string10StringView16find__code__unit(self, str.str.charCodeAt(str.start));
      }
      default: {
        return pattern_len > (self.end - self.start | 0) ? undefined : _M0FPB13find__pattern(self, str);
      }
    }
  }
  function _M0MPC16string6String6repeat(self, n) {
    if (n < 0) {
      return $panic("negative repeat count");
    } else {
      if (n === 0) {
        return "";
      } else {
        if (n === 1) {
          return self;
        } else {
          const len = self.length;
          const total = Math.imul(len, n) | 0;
          if (len === 0 || (total / n | 0) === len) {
            const buf = _M0MPB13StringBuilder21StringBuilder_2einner(total);
            const str = self;
            let _tmp = 0;
            while (true) {
              const _ = _tmp;
              if (_ < n) {
                buf.val = `${buf.val}${str}`;
                _tmp = _ + 1 | 0;
                continue;
              } else {
                break;
              }
            }
            return buf.val;
          } else {
            return $panic("repeat result too large");
          }
        }
      }
    }
  }
  function _M0MPC15array5Array13Array_2einnerGcE(capacity) {
    return capacity >= 0 ? (capacity === 0 ? new _M0TPB5ArrayGcE([], 0) : new _M0TPB5ArrayGcE(new Array(capacity), 0)) : $panic("capacity must be non-negative");
  }
  function _M0MPC15array5Array13Array_2einnerGUsdEE(capacity) {
    return capacity >= 0 ? (capacity === 0 ? new _M0TPB5ArrayGUsdEE([], 0) : new _M0TPB5ArrayGUsdEE(new Array(capacity), 0)) : $panic("capacity must be non-negative");
  }
  function _M0FPB23array__growth__capacity(current, len, required) {
    if (required < len) {
      $panic("Array capacity overflow");
    }
    const start = current === 0 ? 8 : current;
    let _tmp = start;
    while (true) {
      const space = _tmp;
      if (space < required) {
        const next = Math.imul(space, 2) | 0;
        if (next <= space) {
          return required;
        }
        _tmp = next;
        continue;
      } else {
        return space;
      }
    }
  }
  function _M0MPC15array5Array8capacityGRPB5ArrayGdEE(self) {
    return self.buf.length;
  }
  function _M0MPC15array5Array8capacityGRPC16bigint6BigIntE(self) {
    return self.buf.length;
  }
  function _M0MPC15array5Array8capacityGcE(self) {
    return self.buf.length;
  }
  function _M0MPC15array5Array8capacityGdE(self) {
    return self.buf.length;
  }
  function _M0MPC15array5Array14resize__bufferGRPB5ArrayGdEE(self, new_capacity) {
    const old_buf = self.buf;
    self.buf = [];
    const len = self.len;
    const copy_len = len < new_capacity ? len : new_capacity;
    const new_buf = _M0MPB18UninitializedArray23make__and__blit_2einnerGRPB5ArrayGdEE(old_buf, new_capacity, copy_len, 0, 0);
    self.buf = new_buf;
  }
  function _M0MPC15array5Array14resize__bufferGRPC16bigint6BigIntE(self, new_capacity) {
    const old_buf = self.buf;
    self.buf = [];
    const len = self.len;
    const copy_len = len < new_capacity ? len : new_capacity;
    const new_buf = _M0MPB18UninitializedArray23make__and__blit_2einnerGRPC16bigint6BigIntE(old_buf, new_capacity, copy_len, 0, 0);
    self.buf = new_buf;
  }
  function _M0MPC15array5Array14resize__bufferGcE(self, new_capacity) {
    const old_buf = self.buf;
    self.buf = [];
    const len = self.len;
    const copy_len = len < new_capacity ? len : new_capacity;
    const new_buf = _M0MPB18UninitializedArray23make__and__blit_2einnerGcE(old_buf, new_capacity, copy_len, 0, 0);
    self.buf = new_buf;
  }
  function _M0MPC15array5Array14resize__bufferGdE(self, new_capacity) {
    const old_buf = self.buf;
    self.buf = [];
    const len = self.len;
    const copy_len = len < new_capacity ? len : new_capacity;
    const new_buf = _M0MPB18UninitializedArray23make__and__blit_2einnerGdE(old_buf, new_capacity, copy_len, 0, 0);
    self.buf = new_buf;
  }
  function _M0MPC15array5Array7reallocGRPB5ArrayGdEE(self, required) {
    const old_cap = _M0MPC15array5Array8capacityGRPB5ArrayGdEE(self);
    const new_cap = _M0FPB23array__growth__capacity(old_cap, self.len, required);
    _M0MPC15array5Array14resize__bufferGRPB5ArrayGdEE(self, new_cap);
  }
  function _M0MPC15array5Array7reallocGRPC16bigint6BigIntE(self, required) {
    const old_cap = _M0MPC15array5Array8capacityGRPC16bigint6BigIntE(self);
    const new_cap = _M0FPB23array__growth__capacity(old_cap, self.len, required);
    _M0MPC15array5Array14resize__bufferGRPC16bigint6BigIntE(self, new_cap);
  }
  function _M0MPC15array5Array7reallocGcE(self, required) {
    const old_cap = _M0MPC15array5Array8capacityGcE(self);
    const new_cap = _M0FPB23array__growth__capacity(old_cap, self.len, required);
    _M0MPC15array5Array14resize__bufferGcE(self, new_cap);
  }
  function _M0MPC15array5Array7reallocGdE(self, required) {
    const old_cap = _M0MPC15array5Array8capacityGdE(self);
    const new_cap = _M0FPB23array__growth__capacity(old_cap, self.len, required);
    _M0MPC15array5Array14resize__bufferGdE(self, new_cap);
  }
  function _M0MPC15array5Array4pushGRPB5ArrayGdEE(self, value) {
    if (self.len === self.buf.length) {
      _M0MPC15array5Array7reallocGRPB5ArrayGdEE(self, self.len + 1 | 0);
    }
    const length = self.len;
    self.buf[length] = value;
    self.len = length + 1 | 0;
  }
  function _M0MPC15array5Array4pushGRPC16bigint6BigIntE(self, value) {
    if (self.len === self.buf.length) {
      _M0MPC15array5Array7reallocGRPC16bigint6BigIntE(self, self.len + 1 | 0);
    }
    const length = self.len;
    self.buf[length] = value;
    self.len = length + 1 | 0;
  }
  function _M0MPC15array5Array4pushGcE(self, value) {
    if (self.len === self.buf.length) {
      _M0MPC15array5Array7reallocGcE(self, self.len + 1 | 0);
    }
    const length = self.len;
    self.buf[length] = value;
    self.len = length + 1 | 0;
  }
  function _M0MPC15array5Array4pushGdE(self, value) {
    if (self.len === self.buf.length) {
      _M0MPC15array5Array7reallocGdE(self, self.len + 1 | 0);
    }
    const length = self.len;
    self.buf[length] = value;
    self.len = length + 1 | 0;
  }
  function _M0FPB36string__contains__code__unit__scalar(str, start, end, code) {
    let _tmp = start;
    while (true) {
      const i = _tmp;
      if (i < end) {
        if (str.charCodeAt(i) === code) {
          return true;
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return false;
  }
  function _M0FPB28string__contains__code__unit(str, start, end, code) {
    return _M0FPB36string__contains__code__unit__scalar(str, start, end, code);
  }
  function _M0MPC16string10StringView20contains__code__unit(self, code) {
    return _M0FPB28string__contains__code__unit(self.str, self.start, self.end, code);
  }
  function _M0MPC16string10StringView8contains(self, str) {
    const _bind = str.end - str.start | 0;
    switch (_bind) {
      case 0: {
        return true;
      }
      case 1: {
        return _M0MPC16string10StringView20contains__code__unit(self, str.str.charCodeAt(str.start));
      }
      default: {
        const _bind$2 = _M0MPC16string10StringView4find(self, str);
        return !(_bind$2 === undefined);
      }
    }
  }
  function _M0MPC16string6String8contains(self, str) {
    return _M0MPC16string10StringView8contains(new _M0TPC16string10StringView(self, 0, self.length), str);
  }
  function _M0FPB23build__ascii__char__set(chars) {
    let bits0 = 0;
    let bits1 = 0;
    let bits2 = 0;
    let bits3 = 0;
    const _bind = chars.str;
    const _bind$2 = chars.start;
    const _bind$3 = chars.end;
    let _tmp = _bind$2;
    while (true) {
      const _string_index = _tmp;
      if (_string_index < _bind$3) {
        let _decoded_next_string_index;
        let _decoded_char;
        _L: {
          const _bind$4 = _bind.charCodeAt(_string_index);
          if (_bind$4 >= 55296 && _bind$4 <= 56319 && (_string_index + 1 | 0) < _bind$3) {
            const _bind$5 = _bind.charCodeAt(_string_index + 1 | 0);
            if (_bind$5 >= 56320 && _bind$5 <= 57343) {
              const _tmp$2 = _string_index + 2 | 0;
              const _p = (((Math.imul(_bind$4 - 55296 | 0, 1024) | 0) + _bind$5 | 0) - 56320 | 0) + 65536 | 0;
              _decoded_next_string_index = _tmp$2;
              _decoded_char = _p;
              break _L;
            } else {
              const _tmp$2 = _string_index + 1 | 0;
              const _p = _bind$4;
              _decoded_next_string_index = _tmp$2;
              _decoded_char = _p;
              break _L;
            }
          } else {
            const _tmp$2 = _string_index + 1 | 0;
            const _p = _bind$4;
            _decoded_next_string_index = _tmp$2;
            _decoded_char = _p;
            break _L;
          }
        }
        const code = _decoded_char;
        if (code >>> 0 < 128 >>> 0) {
          const bit = 1 << (code & 31);
          const _bind$4 = code >>> 5 | 0;
          switch (_bind$4) {
            case 0: {
              bits0 = bits0 | bit;
              break;
            }
            case 1: {
              bits1 = bits1 | bit;
              break;
            }
            case 2: {
              bits2 = bits2 | bit;
              break;
            }
            default: {
              bits3 = bits3 | bit;
            }
          }
        } else {
          return undefined;
        }
        _tmp = _decoded_next_string_index;
        continue;
      } else {
        break;
      }
    }
    return { _0: bits0, _1: bits1, _2: bits2, _3: bits3 };
  }
  function _M0FPB26ascii__char__set__contains(bits0, bits1, bits2, bits3, code) {
    if (code >>> 0 < 128 >>> 0) {
      const bit = 1 << (code & 31);
      const _bind = code >>> 5 | 0;
      switch (_bind) {
        case 0: {
          return (bits0 & bit) !== 0;
        }
        case 1: {
          return (bits1 & bit) !== 0;
        }
        case 2: {
          return (bits2 & bit) !== 0;
        }
        default: {
          return (bits3 & bit) !== 0;
        }
      }
    } else {
      return false;
    }
  }
  function _M0FPB34string__trim__start__ascii__scalar(str, start, end, bits0, bits1, bits2, bits3) {
    let _tmp = start;
    while (true) {
      const pos = _tmp;
      let _tmp$2;
      if (pos < end) {
        const _p = str.charCodeAt(pos);
        _tmp$2 = _M0FPB26ascii__char__set__contains(bits0, bits1, bits2, bits3, _p);
      } else {
        _tmp$2 = false;
      }
      if (_tmp$2) {
        _tmp = pos + 1 | 0;
        continue;
      } else {
        return pos;
      }
    }
  }
  function _M0FPB32string__trim__end__ascii__scalar(str, start, end, bits0, bits1, bits2, bits3) {
    let _tmp = end;
    while (true) {
      const pos = _tmp;
      let _tmp$2;
      if (pos > start) {
        const _p = str.charCodeAt(pos - 1 | 0);
        _tmp$2 = _M0FPB26ascii__char__set__contains(bits0, bits1, bits2, bits3, _p);
      } else {
        _tmp$2 = false;
      }
      if (_tmp$2) {
        _tmp = pos - 1 | 0;
        continue;
      } else {
        return pos;
      }
    }
  }
  function _M0FPB26string__trim__start__ascii(str, start, end, _chars, bits0, bits1, bits2, bits3) {
    return _M0FPB34string__trim__start__ascii__scalar(str, start, end, bits0, bits1, bits2, bits3);
  }
  function _M0FPB24string__trim__end__ascii(str, start, end, _chars, bits0, bits1, bits2, bits3) {
    return _M0FPB32string__trim__end__ascii__scalar(str, start, end, bits0, bits1, bits2, bits3);
  }
  function _M0MPC16string10StringView14contains__char(self, c) {
    const len = self.end - self.start | 0;
    if (len > 0) {
      const c$2 = c;
      if (c$2 >= 0 && c$2 <= 65535) {
        return _M0MPC16string10StringView20contains__code__unit(self, c$2 & 65535);
      } else {
        if (c$2 < 0) {
          return false;
        } else {
          if (len >= 2) {
            const adj = c$2 - 65536 | 0;
            const high = 55296 + (adj >> 10) | 0;
            if (high <= 65535) {
              const high$2 = high & 65535;
              const low = (56320 + (adj & 1023) | 0) & 65535;
              let _tmp = 0;
              while (true) {
                const i = _tmp;
                if (i < (len - 1 | 0)) {
                  if (self.str.charCodeAt(self.start + i | 0) === high$2) {
                    if (self.str.charCodeAt(self.start + (i + 1 | 0) | 0) === low) {
                      return true;
                    }
                    _tmp = i + 2 | 0;
                    continue;
                  }
                  _tmp = i + 1 | 0;
                  continue;
                } else {
                  break;
                }
              }
            } else {
              return false;
            }
          } else {
            return false;
          }
        }
      }
      return false;
    } else {
      return false;
    }
  }
  function _M0MPC16string10StringView24trim__start__with__chars(self, chars) {
    let _tmp = self;
    while (true) {
      const x = _tmp;
      if ((x.end - x.start | 0) === 0) {
        return x;
      } else {
        const _c = _M0MPC16string6String16unsafe__char__at(x.str, _M0MPC16string6String29offset__of__nth__char_2einner(x.str, 0, x.start, x.end));
        const _tmp$2 = x.str;
        const _bind = _M0MPC16string6String29offset__of__nth__char_2einner(x.str, 1, x.start, x.end);
        let _tmp$3;
        if (_bind === undefined) {
          _tmp$3 = x.end;
        } else {
          const _Some = _bind;
          _tmp$3 = _Some;
        }
        const _x = new _M0TPC16string10StringView(_tmp$2, _tmp$3, x.end);
        if (_M0MPC16string10StringView14contains__char(chars, _c)) {
          _tmp = _x;
          continue;
        } else {
          return x;
        }
      }
    }
  }
  function _M0MPC16string10StringView22trim__end__with__chars(self, chars) {
    let _tmp = self;
    while (true) {
      const x = _tmp;
      if ((x.end - x.start | 0) === 0) {
        return x;
      } else {
        const _c = _M0MPC16string6String16unsafe__char__at(x.str, _M0MPC16string6String29offset__of__nth__char_2einner(x.str, -1, x.start, x.end));
        const _x = new _M0TPC16string10StringView(x.str, x.start, _M0MPC16string6String29offset__of__nth__char_2einner(x.str, -1, x.start, x.end));
        if (_M0MPC16string10StringView14contains__char(chars, _c)) {
          _tmp = _x;
          continue;
        } else {
          return x;
        }
      }
    }
  }
  function _M0MPC16string10StringView12trim_2einner(self, chars) {
    const _bind = _M0FPB23build__ascii__char__set(chars);
    if (_bind === undefined) {
      return _M0MPC16string10StringView22trim__end__with__chars(_M0MPC16string10StringView24trim__start__with__chars(self, chars), chars);
    } else {
      const _Some = _bind;
      const _x = _Some;
      const _bits0 = _x._0;
      const _bits1 = _x._1;
      const _bits2 = _x._2;
      const _bits3 = _x._3;
      const start = _M0FPB26string__trim__start__ascii(self.str, self.start, self.end, chars, _bits0, _bits1, _bits2, _bits3);
      const end = _M0FPB24string__trim__end__ascii(self.str, start, self.end, chars, _bits0, _bits1, _bits2, _bits3);
      return new _M0TPC16string10StringView(self.str, start, end);
    }
  }
  function _M0MPC16string6String12trim_2einner(self, chars) {
    return _M0MPC16string10StringView12trim_2einner(new _M0TPC16string10StringView(self, 0, self.length), chars);
  }
  function _M0MPC16string6String4trim(self, chars$46$opt) {
    let chars;
    if (chars$46$opt === undefined) {
      chars = _M0MPC16string6String4trimN6recordS1405;
    } else {
      const _Some = chars$46$opt;
      chars = _Some;
    }
    return _M0MPC16string6String12trim_2einner(self, chars);
  }
  function _M0MPC16string10StringView3get(self, idx) {
    return idx >= 0 && idx < (self.end - self.start | 0) ? self.str.charCodeAt(self.start + idx | 0) : -1;
  }
  function _M0MPC16string10StringView9get__char(self, idx) {
    if (idx >= 0 && idx < (self.end - self.start | 0)) {
      const c = self.str.charCodeAt(self.start + idx | 0);
      if (c >= 55296 && c <= 56319) {
        if ((idx + 1 | 0) < (self.end - self.start | 0)) {
          const next = self.str.charCodeAt(self.start + (idx + 1 | 0) | 0);
          return next >= 56320 && next <= 57343 ? _M0FPB32code__point__of__surrogate__pair(c, next) : -1;
        } else {
          return -1;
        }
      } else {
        return c >= 56320 && c <= 57343 ? -1 : c;
      }
    } else {
      return -1;
    }
  }
  function _M0IPC16string6StringPB12ToStringView16to__string__view(self) {
    return new _M0TPC16string10StringView(self, 0, self.length);
  }
  function _M0FPB19join__string__viewsGsE(parts, separator) {
    if ((parts.end - parts.start | 0) === 0) {
      return "";
    } else {
      if ((parts.end - parts.start | 0) === 1) {
        const _one = parts.buf[parts.start];
        return _M0MPC16string10StringView9to__owned(_M0IPC16string6StringPB12ToStringView16to__string__view(_one));
      } else {
        const _first = parts.buf[parts.start];
        const _x_buf = parts.buf;
        const _x_start = 1 + parts.start | 0;
        const _x_end = parts.end;
        const separator$2 = _M0MPC16string10StringView9to__owned(separator);
        let result = _M0MPC16string10StringView9to__owned(_M0IPC16string6StringPB12ToStringView16to__string__view(_first));
        const _bind = _x_end - _x_start | 0;
        let _tmp = 0;
        while (true) {
          const _ = _tmp;
          if (_ < _bind) {
            const part = _x_buf[_x_start + _ | 0];
            result = `${result}${separator$2}`;
            result = `${result}${_M0MPC16string10StringView9to__owned(_M0IPC16string6StringPB12ToStringView16to__string__view(part))}`;
            _tmp = _ + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        return result;
      }
    }
  }
  function _M0IPC16string6StringPB7Compare7compare(self, other) {
    const len = self.length;
    const _bind = $compare_int(len, other.length);
    if (_bind === 0) {
      let _tmp = 0;
      while (true) {
        const i = _tmp;
        if (i < len) {
          const x = self.charCodeAt(i);
          const y = other.charCodeAt(i);
          if (x !== y) {
            return x < y ? -1 : 1;
          }
          _tmp = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      return 0;
    } else {
      return _bind;
    }
  }
  function _M0MPC16string6String9to__array(self) {
    const chars = _M0MPC15array5Array13Array_2einnerGcE(self.length);
    const _bind = self.length;
    let _tmp = 0;
    while (true) {
      const _string_index = _tmp;
      if (_string_index < _bind) {
        let _decoded_next_string_index;
        let _decoded_char;
        _L: {
          const _bind$2 = self.charCodeAt(_string_index);
          if (_bind$2 >= 55296 && _bind$2 <= 56319 && (_string_index + 1 | 0) < _bind) {
            const _bind$3 = self.charCodeAt(_string_index + 1 | 0);
            if (_bind$3 >= 56320 && _bind$3 <= 57343) {
              const _tmp$2 = _string_index + 2 | 0;
              const _p = (((Math.imul(_bind$2 - 55296 | 0, 1024) | 0) + _bind$3 | 0) - 56320 | 0) + 65536 | 0;
              _decoded_next_string_index = _tmp$2;
              _decoded_char = _p;
              break _L;
            } else {
              const _tmp$2 = _string_index + 1 | 0;
              const _p = _bind$2;
              _decoded_next_string_index = _tmp$2;
              _decoded_char = _p;
              break _L;
            }
          } else {
            const _tmp$2 = _string_index + 1 | 0;
            const _p = _bind$2;
            _decoded_next_string_index = _tmp$2;
            _decoded_char = _p;
            break _L;
          }
        }
        _M0MPC15array5Array4pushGcE(chars, _decoded_char);
        _tmp = _decoded_next_string_index;
        continue;
      } else {
        break;
      }
    }
    return chars;
  }
  function _M0IPC13int3IntPB4Show10to__string(self) {
    return _M0MPC13int3Int18to__string_2einner(self, 10);
  }
  function _M0MPC15array5Array20unsafe__make__uninitGlE(len) {
    return new _M0TPB5ArrayGlE(new Array(len), len);
  }
  function _M0MPC15array5Array20unsafe__make__uninitGRPC16bigint6BigIntE(len) {
    return new _M0TPB5ArrayGRPC16bigint6BigIntE(new Array(len), len);
  }
  function _M0MPC15array5Array20unsafe__make__uninitGiE(len) {
    return new _M0TPB5ArrayGiE(new Array(len), len);
  }
  function _M0MPC15array9ArrayView4joinGsE(self, separator) {
    return _M0FPB19join__string__viewsGsE(self, separator);
  }
  function _M0MPC16option6Option10unwrap__orGcE(self, default$$) {
    if (self === -1) {
      return default$$;
    } else {
      const _Some = self;
      const _t = _Some;
      return _t;
    }
  }
  function _M0MPC16option6Option3mapGRPC16string10StringViewsE(self, f) {
    if (self === undefined) {
      return undefined;
    } else {
      const _Some = self;
      const _t = _Some;
      return f(_t);
    }
  }
  function _M0FPB21calc__grow__threshold(capacity) {
    return (Math.imul(capacity / 16 | 0, 13) | 0) + ((Math.imul(capacity % 16 | 0, 13) | 0) / 16 | 0) | 0;
  }
  function _M0MPC13int3Int20next__power__of__two(self) {
    if (self >= 0) {
      if (self <= 1) {
        return 1;
      }
      if (self > 1073741824) {
        return 1073741824;
      }
      return (2147483647 >> (Math.clz32(self - 1 | 0) - 1 | 0)) + 1 | 0;
    } else {
      return $panic();
    }
  }
  function _M0FPB8new__mapGsRPC14json4JsonE(capacity) {
    const capacity$2 = _M0MPC13int3Int20next__power__of__two(capacity);
    const _bind = capacity$2 - 1 | 0;
    const _bind$2 = _M0FPB21calc__grow__threshold(capacity$2);
    const _bind$3 = $make_array_len_and_init(capacity$2, undefined);
    const _bind$4 = undefined;
    return new _M0TPB3MapGsRPC14json4JsonE(_bind$3, 0, capacity$2, _bind, _bind$2, _bind$4, -1);
  }
  function _M0FPB8new__mapGsdE(capacity) {
    const capacity$2 = _M0MPC13int3Int20next__power__of__two(capacity);
    const _bind = capacity$2 - 1 | 0;
    const _bind$2 = _M0FPB21calc__grow__threshold(capacity$2);
    const _bind$3 = $make_array_len_and_init(capacity$2, undefined);
    const _bind$4 = undefined;
    return new _M0TPB3MapGsdE(_bind$3, 0, capacity$2, _bind, _bind$2, _bind$4, -1);
  }
  function _M0FPB21capacity__for__length(length) {
    if (length <= _M0FPB21calc__grow__threshold(1073741824)) {
      let capacity = _M0MPC13int3Int20next__power__of__two(length);
      if (length > _M0FPB21calc__grow__threshold(capacity)) {
        capacity = Math.imul(capacity, 2) | 0;
      }
      return capacity;
    } else {
      return $panic("Map capacity overflow");
    }
  }
  function _M0MPB3Map20add__entry__to__tailGsRPC14json4JsonE(self, idx, entry) {
    const _bind = self.tail;
    if (_bind === -1) {
      self.head = entry;
    } else {
      const _tmp = self.entries;
      const _p = _bind >>> 0 < _tmp.length ? _tmp[_bind] : $oob();
      let _tmp$2;
      if (_p === undefined) {
        _tmp$2 = $panic();
      } else {
        const _p$2 = _p;
        _tmp$2 = _p$2;
      }
      _tmp$2.next = entry;
    }
    self.tail = idx;
    self.entries[idx] = entry;
    self.size = self.size + 1 | 0;
  }
  function _M0MPB3Map20add__entry__to__tailGsdE(self, idx, entry) {
    const _bind = self.tail;
    if (_bind === -1) {
      self.head = entry;
    } else {
      const _tmp = self.entries;
      const _p = _bind >>> 0 < _tmp.length ? _tmp[_bind] : $oob();
      let _tmp$2;
      if (_p === undefined) {
        _tmp$2 = $panic();
      } else {
        const _p$2 = _p;
        _tmp$2 = _p$2;
      }
      _tmp$2.next = entry;
    }
    self.tail = idx;
    self.entries[idx] = entry;
    self.size = self.size + 1 | 0;
  }
  function _M0MPB3Map10set__entryGsRPC14json4JsonE(self, entry, new_idx) {
    const _bind = entry.next;
    if (_bind === undefined) {
      self.tail = new_idx;
    } else {
      const _Some = _bind;
      const _next = _Some;
      _next.prev = new_idx;
    }
    self.entries[new_idx] = entry;
  }
  function _M0MPB3Map10set__entryGsdE(self, entry, new_idx) {
    const _bind = entry.next;
    if (_bind === undefined) {
      self.tail = new_idx;
    } else {
      const _Some = _bind;
      const _next = _Some;
      _next.prev = new_idx;
    }
    self.entries[new_idx] = entry;
  }
  function _M0MPB3Map10push__awayGsRPC14json4JsonE(self, idx, entry) {
    let _tmp = entry.psl + 1 | 0;
    let _tmp$2 = idx + 1 & self.capacity_mask;
    let _tmp$3 = entry;
    while (true) {
      const psl = _tmp;
      const idx$2 = _tmp$2;
      const entry$2 = _tmp$3;
      const _bind = self.entries[idx$2];
      if (_bind === undefined) {
        entry$2.psl = psl;
        _M0MPB3Map10set__entryGsRPC14json4JsonE(self, entry$2, idx$2);
        return;
      } else {
        const _Some = _bind;
        const _curr_entry = _Some;
        if (psl > _curr_entry.psl) {
          entry$2.psl = psl;
          _M0MPB3Map10set__entryGsRPC14json4JsonE(self, entry$2, idx$2);
          _tmp = _curr_entry.psl + 1 | 0;
          _tmp$2 = idx$2 + 1 & self.capacity_mask;
          _tmp$3 = _curr_entry;
          continue;
        } else {
          _tmp = psl + 1 | 0;
          _tmp$2 = idx$2 + 1 & self.capacity_mask;
          continue;
        }
      }
    }
  }
  function _M0MPB3Map10push__awayGsdE(self, idx, entry) {
    let _tmp = entry.psl + 1 | 0;
    let _tmp$2 = idx + 1 & self.capacity_mask;
    let _tmp$3 = entry;
    while (true) {
      const psl = _tmp;
      const idx$2 = _tmp$2;
      const entry$2 = _tmp$3;
      const _bind = self.entries[idx$2];
      if (_bind === undefined) {
        entry$2.psl = psl;
        _M0MPB3Map10set__entryGsdE(self, entry$2, idx$2);
        return;
      } else {
        const _Some = _bind;
        const _curr_entry = _Some;
        if (psl > _curr_entry.psl) {
          entry$2.psl = psl;
          _M0MPB3Map10set__entryGsdE(self, entry$2, idx$2);
          _tmp = _curr_entry.psl + 1 | 0;
          _tmp$2 = idx$2 + 1 & self.capacity_mask;
          _tmp$3 = _curr_entry;
          continue;
        } else {
          _tmp = psl + 1 | 0;
          _tmp$2 = idx$2 + 1 & self.capacity_mask;
          continue;
        }
      }
    }
  }
  function _M0MPB3Map20rehash__place__entryGsRPC14json4JsonE(self, outer) {
    const hash = outer.hash;
    let _tmp = 0;
    let _tmp$2 = hash & self.capacity_mask;
    while (true) {
      const psl = _tmp;
      const idx = _tmp$2;
      const _bind = self.entries[idx];
      if (_bind === undefined) {
        outer.psl = psl;
        outer.prev = self.tail;
        _M0MPB3Map20add__entry__to__tailGsRPC14json4JsonE(self, idx, outer);
        return undefined;
      } else {
        const _Some = _bind;
        const _curr = _Some;
        if (psl > _curr.psl) {
          _M0MPB3Map10push__awayGsRPC14json4JsonE(self, idx, _curr);
          outer.psl = psl;
          outer.prev = self.tail;
          _M0MPB3Map20add__entry__to__tailGsRPC14json4JsonE(self, idx, outer);
          return undefined;
        } else {
          _tmp = psl + 1 | 0;
          _tmp$2 = idx + 1 & self.capacity_mask;
          continue;
        }
      }
    }
  }
  function _M0MPB3Map20rehash__place__entryGsdE(self, outer) {
    const hash = outer.hash;
    let _tmp = 0;
    let _tmp$2 = hash & self.capacity_mask;
    while (true) {
      const psl = _tmp;
      const idx = _tmp$2;
      const _bind = self.entries[idx];
      if (_bind === undefined) {
        outer.psl = psl;
        outer.prev = self.tail;
        _M0MPB3Map20add__entry__to__tailGsdE(self, idx, outer);
        return undefined;
      } else {
        const _Some = _bind;
        const _curr = _Some;
        if (psl > _curr.psl) {
          _M0MPB3Map10push__awayGsdE(self, idx, _curr);
          outer.psl = psl;
          outer.prev = self.tail;
          _M0MPB3Map20add__entry__to__tailGsdE(self, idx, outer);
          return undefined;
        } else {
          _tmp = psl + 1 | 0;
          _tmp$2 = idx + 1 & self.capacity_mask;
          continue;
        }
      }
    }
  }
  function _M0MPB3Map4growGsRPC14json4JsonE(self) {
    const old_head = self.head;
    const new_capacity = self.capacity << 1;
    self.entries = $make_array_len_and_init(new_capacity, undefined);
    self.capacity = new_capacity;
    self.capacity_mask = new_capacity - 1 | 0;
    self.grow_at = _M0FPB21calc__grow__threshold(self.capacity);
    self.size = 0;
    self.head = undefined;
    self.tail = -1;
    let _tmp = old_head;
    while (true) {
      const x = _tmp;
      if (x === undefined) {
        return;
      } else {
        const _Some = x;
        const _e = _Some;
        const next_in_chain = _e.next;
        _e.next = undefined;
        _M0MPB3Map20rehash__place__entryGsRPC14json4JsonE(self, _e);
        _tmp = next_in_chain;
        continue;
      }
    }
  }
  function _M0MPB3Map4growGsdE(self) {
    const old_head = self.head;
    const new_capacity = self.capacity << 1;
    self.entries = $make_array_len_and_init(new_capacity, undefined);
    self.capacity = new_capacity;
    self.capacity_mask = new_capacity - 1 | 0;
    self.grow_at = _M0FPB21calc__grow__threshold(self.capacity);
    self.size = 0;
    self.head = undefined;
    self.tail = -1;
    let _tmp = old_head;
    while (true) {
      const x = _tmp;
      if (x === undefined) {
        return;
      } else {
        const _Some = x;
        const _e = _Some;
        const next_in_chain = _e.next;
        _e.next = undefined;
        _M0MPB3Map20rehash__place__entryGsdE(self, _e);
        _tmp = next_in_chain;
        continue;
      }
    }
  }
  function _M0MPB3Map15set__with__hashGsRPC14json4JsonE(self, key, value, hash) {
    let _tmp = 0;
    let _tmp$2 = hash & self.capacity_mask;
    while (true) {
      const psl = _tmp;
      const idx = _tmp$2;
      const _bind = self.entries[idx];
      if (_bind === undefined) {
        if (self.size >= self.grow_at) {
          _M0MPB3Map4growGsRPC14json4JsonE(self);
          _tmp = 0;
          _tmp$2 = hash & self.capacity_mask;
          continue;
        }
        const _bind$2 = self.tail;
        const _bind$3 = undefined;
        const entry = new _M0TPB5EntryGsRPC14json4JsonE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGsRPC14json4JsonE(self, idx, entry);
        return undefined;
      } else {
        const _Some = _bind;
        const _curr_entry = _Some;
        if (_curr_entry.hash === hash && _curr_entry.key === key) {
          _curr_entry.value = value;
          return undefined;
        }
        if (psl > _curr_entry.psl) {
          if (self.size >= self.grow_at) {
            _M0MPB3Map4growGsRPC14json4JsonE(self);
            _tmp = 0;
            _tmp$2 = hash & self.capacity_mask;
            continue;
          }
          _M0MPB3Map10push__awayGsRPC14json4JsonE(self, idx, _curr_entry);
          const _bind$2 = self.tail;
          const _bind$3 = undefined;
          const entry = new _M0TPB5EntryGsRPC14json4JsonE(_bind$2, _bind$3, psl, hash, key, value);
          _M0MPB3Map20add__entry__to__tailGsRPC14json4JsonE(self, idx, entry);
          return undefined;
        }
        _tmp = psl + 1 | 0;
        _tmp$2 = idx + 1 & self.capacity_mask;
        continue;
      }
    }
  }
  function _M0MPB3Map15set__with__hashGsdE(self, key, value, hash) {
    let _tmp = 0;
    let _tmp$2 = hash & self.capacity_mask;
    while (true) {
      const psl = _tmp;
      const idx = _tmp$2;
      const _bind = self.entries[idx];
      if (_bind === undefined) {
        if (self.size >= self.grow_at) {
          _M0MPB3Map4growGsdE(self);
          _tmp = 0;
          _tmp$2 = hash & self.capacity_mask;
          continue;
        }
        const _bind$2 = self.tail;
        const _bind$3 = undefined;
        const entry = new _M0TPB5EntryGsdE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGsdE(self, idx, entry);
        return undefined;
      } else {
        const _Some = _bind;
        const _curr_entry = _Some;
        if (_curr_entry.hash === hash && _curr_entry.key === key) {
          _curr_entry.value = value;
          return undefined;
        }
        if (psl > _curr_entry.psl) {
          if (self.size >= self.grow_at) {
            _M0MPB3Map4growGsdE(self);
            _tmp = 0;
            _tmp$2 = hash & self.capacity_mask;
            continue;
          }
          _M0MPB3Map10push__awayGsdE(self, idx, _curr_entry);
          const _bind$2 = self.tail;
          const _bind$3 = undefined;
          const entry = new _M0TPB5EntryGsdE(_bind$2, _bind$3, psl, hash, key, value);
          _M0MPB3Map20add__entry__to__tailGsdE(self, idx, entry);
          return undefined;
        }
        _tmp = psl + 1 | 0;
        _tmp$2 = idx + 1 & self.capacity_mask;
        continue;
      }
    }
  }
  function _M0MPB3Map15set__with__hashGsRP410yangyiding15cairn_2dmeasure3src4core10FormulaDefE(self, key, value, hash) {
    let _tmp = 0;
    let _tmp$2 = hash & self.capacity_mask;
    while (true) {
      const psl = _tmp;
      const idx = _tmp$2;
      const _bind = self.entries[idx];
      if (_bind === undefined) {
        if (self.size >= self.grow_at) {
          _M0MPB3Map4growGsRPC14json4JsonE(self);
          _tmp = 0;
          _tmp$2 = hash & self.capacity_mask;
          continue;
        }
        const _bind$2 = self.tail;
        const _bind$3 = undefined;
        const entry = new _M0TPB5EntryGsRP410yangyiding15cairn_2dmeasure3src4core10FormulaDefE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGsRPC14json4JsonE(self, idx, entry);
        return undefined;
      } else {
        const _Some = _bind;
        const _curr_entry = _Some;
        if (_curr_entry.hash === hash && _curr_entry.key === key) {
          _curr_entry.value = value;
          return undefined;
        }
        if (psl > _curr_entry.psl) {
          if (self.size >= self.grow_at) {
            _M0MPB3Map4growGsRPC14json4JsonE(self);
            _tmp = 0;
            _tmp$2 = hash & self.capacity_mask;
            continue;
          }
          _M0MPB3Map10push__awayGsRPC14json4JsonE(self, idx, _curr_entry);
          const _bind$2 = self.tail;
          const _bind$3 = undefined;
          const entry = new _M0TPB5EntryGsRP410yangyiding15cairn_2dmeasure3src4core10FormulaDefE(_bind$2, _bind$3, psl, hash, key, value);
          _M0MPB3Map20add__entry__to__tailGsRPC14json4JsonE(self, idx, entry);
          return undefined;
        }
        _tmp = psl + 1 | 0;
        _tmp$2 = idx + 1 & self.capacity_mask;
        continue;
      }
    }
  }
  function _M0MPB3Map15set__with__hashGsRPB5ArrayGdEE(self, key, value, hash) {
    let _tmp = 0;
    let _tmp$2 = hash & self.capacity_mask;
    while (true) {
      const psl = _tmp;
      const idx = _tmp$2;
      const _bind = self.entries[idx];
      if (_bind === undefined) {
        if (self.size >= self.grow_at) {
          _M0MPB3Map4growGsRPC14json4JsonE(self);
          _tmp = 0;
          _tmp$2 = hash & self.capacity_mask;
          continue;
        }
        const _bind$2 = self.tail;
        const _bind$3 = undefined;
        const entry = new _M0TPB5EntryGsRPB5ArrayGdEE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGsRPC14json4JsonE(self, idx, entry);
        return undefined;
      } else {
        const _Some = _bind;
        const _curr_entry = _Some;
        if (_curr_entry.hash === hash && _curr_entry.key === key) {
          _curr_entry.value = value;
          return undefined;
        }
        if (psl > _curr_entry.psl) {
          if (self.size >= self.grow_at) {
            _M0MPB3Map4growGsRPC14json4JsonE(self);
            _tmp = 0;
            _tmp$2 = hash & self.capacity_mask;
            continue;
          }
          _M0MPB3Map10push__awayGsRPC14json4JsonE(self, idx, _curr_entry);
          const _bind$2 = self.tail;
          const _bind$3 = undefined;
          const entry = new _M0TPB5EntryGsRPB5ArrayGdEE(_bind$2, _bind$3, psl, hash, key, value);
          _M0MPB3Map20add__entry__to__tailGsRPC14json4JsonE(self, idx, entry);
          return undefined;
        }
        _tmp = psl + 1 | 0;
        _tmp$2 = idx + 1 & self.capacity_mask;
        continue;
      }
    }
  }
  function _M0MPB3Map15set__with__hashGsRP410yangyiding15cairn_2dmeasure3src4core5ValueE(self, key, value, hash) {
    let _tmp = 0;
    let _tmp$2 = hash & self.capacity_mask;
    while (true) {
      const psl = _tmp;
      const idx = _tmp$2;
      const _bind = self.entries[idx];
      if (_bind === undefined) {
        if (self.size >= self.grow_at) {
          _M0MPB3Map4growGsRPC14json4JsonE(self);
          _tmp = 0;
          _tmp$2 = hash & self.capacity_mask;
          continue;
        }
        const _bind$2 = self.tail;
        const _bind$3 = undefined;
        const entry = new _M0TPB5EntryGsRP410yangyiding15cairn_2dmeasure3src4core5ValueE(_bind$2, _bind$3, psl, hash, key, value);
        _M0MPB3Map20add__entry__to__tailGsRPC14json4JsonE(self, idx, entry);
        return undefined;
      } else {
        const _Some = _bind;
        const _curr_entry = _Some;
        if (_curr_entry.hash === hash && _curr_entry.key === key) {
          _curr_entry.value = value;
          return undefined;
        }
        if (psl > _curr_entry.psl) {
          if (self.size >= self.grow_at) {
            _M0MPB3Map4growGsRPC14json4JsonE(self);
            _tmp = 0;
            _tmp$2 = hash & self.capacity_mask;
            continue;
          }
          _M0MPB3Map10push__awayGsRPC14json4JsonE(self, idx, _curr_entry);
          const _bind$2 = self.tail;
          const _bind$3 = undefined;
          const entry = new _M0TPB5EntryGsRP410yangyiding15cairn_2dmeasure3src4core5ValueE(_bind$2, _bind$3, psl, hash, key, value);
          _M0MPB3Map20add__entry__to__tailGsRPC14json4JsonE(self, idx, entry);
          return undefined;
        }
        _tmp = psl + 1 | 0;
        _tmp$2 = idx + 1 & self.capacity_mask;
        continue;
      }
    }
  }
  function _M0MPB3Map3setGsRPC14json4JsonE(self, key, value) {
    _M0MPB3Map15set__with__hashGsRPC14json4JsonE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
  }
  function _M0MPB3Map3setGsdE(self, key, value) {
    _M0MPB3Map15set__with__hashGsdE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
  }
  function _M0MPB3Map3setGsRP410yangyiding15cairn_2dmeasure3src4core10FormulaDefE(self, key, value) {
    _M0MPB3Map15set__with__hashGsRP410yangyiding15cairn_2dmeasure3src4core10FormulaDefE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
  }
  function _M0MPB3Map3setGsRPB5ArrayGdEE(self, key, value) {
    _M0MPB3Map15set__with__hashGsRPB5ArrayGdEE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
  }
  function _M0MPB3Map3setGsRP410yangyiding15cairn_2dmeasure3src4core5ValueE(self, key, value) {
    _M0MPB3Map15set__with__hashGsRP410yangyiding15cairn_2dmeasure3src4core5ValueE(self, key, value, _M0IPC16string6StringPB4Hash4hash(key));
  }
  function _M0MPB3Map3MapGsRPC14json4JsonE(arr, capacity) {
    const length = arr.end - arr.start | 0;
    let capacity$2;
    if (capacity === undefined) {
      capacity$2 = length === 0 ? 8 : _M0FPB21capacity__for__length(length);
    } else {
      const _Some = capacity;
      const _capacity = _Some;
      capacity$2 = _capacity >= 0 ? _M0FPB21capacity__for__length(_capacity > length ? _capacity : length) : $panic("capacity must be non-negative");
    }
    const m = _M0FPB8new__mapGsRPC14json4JsonE(capacity$2);
    const _bind = arr.end - arr.start | 0;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind) {
        const e = arr.buf[arr.start + _ | 0];
        _M0MPB3Map3setGsRPC14json4JsonE(m, e._0, e._1);
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return m;
  }
  function _M0MPB3Map3MapGsdE(arr, capacity) {
    const length = arr.end - arr.start | 0;
    let capacity$2;
    if (capacity === undefined) {
      capacity$2 = length === 0 ? 8 : _M0FPB21capacity__for__length(length);
    } else {
      const _Some = capacity;
      const _capacity = _Some;
      capacity$2 = _capacity >= 0 ? _M0FPB21capacity__for__length(_capacity > length ? _capacity : length) : $panic("capacity must be non-negative");
    }
    const m = _M0FPB8new__mapGsdE(capacity$2);
    const _bind = arr.end - arr.start | 0;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind) {
        const e = arr.buf[arr.start + _ | 0];
        _M0MPB3Map3setGsdE(m, e._0, e._1);
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return m;
  }
  function _M0MPB3Map3MapGsRP410yangyiding15cairn_2dmeasure3src4core10FormulaDefE(arr, capacity) {
    const length = arr.end - arr.start | 0;
    let capacity$2;
    if (capacity === undefined) {
      capacity$2 = length === 0 ? 8 : _M0FPB21capacity__for__length(length);
    } else {
      const _Some = capacity;
      const _capacity = _Some;
      capacity$2 = _capacity >= 0 ? _M0FPB21capacity__for__length(_capacity > length ? _capacity : length) : $panic("capacity must be non-negative");
    }
    const m = _M0FPB8new__mapGsRPC14json4JsonE(capacity$2);
    const _bind = arr.end - arr.start | 0;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind) {
        const e = arr.buf[arr.start + _ | 0];
        _M0MPB3Map3setGsRP410yangyiding15cairn_2dmeasure3src4core10FormulaDefE(m, e._0, e._1);
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return m;
  }
  function _M0MPB3Map3MapGsRPB5ArrayGdEE(arr, capacity) {
    const length = arr.end - arr.start | 0;
    let capacity$2;
    if (capacity === undefined) {
      capacity$2 = length === 0 ? 8 : _M0FPB21capacity__for__length(length);
    } else {
      const _Some = capacity;
      const _capacity = _Some;
      capacity$2 = _capacity >= 0 ? _M0FPB21capacity__for__length(_capacity > length ? _capacity : length) : $panic("capacity must be non-negative");
    }
    const m = _M0FPB8new__mapGsRPC14json4JsonE(capacity$2);
    const _bind = arr.end - arr.start | 0;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind) {
        const e = arr.buf[arr.start + _ | 0];
        _M0MPB3Map3setGsRPB5ArrayGdEE(m, e._0, e._1);
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return m;
  }
  function _M0MPB3Map3MapGsRP410yangyiding15cairn_2dmeasure3src4core5ValueE(arr, capacity) {
    const length = arr.end - arr.start | 0;
    let capacity$2;
    if (capacity === undefined) {
      capacity$2 = length === 0 ? 8 : _M0FPB21capacity__for__length(length);
    } else {
      const _Some = capacity;
      const _capacity = _Some;
      capacity$2 = _capacity >= 0 ? _M0FPB21capacity__for__length(_capacity > length ? _capacity : length) : $panic("capacity must be non-negative");
    }
    const m = _M0FPB8new__mapGsRPC14json4JsonE(capacity$2);
    const _bind = arr.end - arr.start | 0;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind) {
        const e = arr.buf[arr.start + _ | 0];
        _M0MPB3Map3setGsRP410yangyiding15cairn_2dmeasure3src4core5ValueE(m, e._0, e._1);
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return m;
  }
  function _M0MPB3Map3getGsRPC14json4JsonE(self, key) {
    const hash = _M0IPC16string6StringPB4Hash4hash(key);
    let _tmp = 0;
    let _tmp$2 = hash & self.capacity_mask;
    while (true) {
      const i = _tmp;
      const idx = _tmp$2;
      const _bind = self.entries[idx];
      if (_bind === undefined) {
        return undefined;
      } else {
        const _Some = _bind;
        const _entry = _Some;
        if (_entry.hash === hash && _entry.key === key) {
          return _entry.value;
        }
        if (i > _entry.psl) {
          return undefined;
        }
        _tmp = i + 1 | 0;
        _tmp$2 = idx + 1 & self.capacity_mask;
        continue;
      }
    }
  }
  function _M0MPB3Map3getGsdE(self, key) {
    const hash = _M0IPC16string6StringPB4Hash4hash(key);
    let _tmp = 0;
    let _tmp$2 = hash & self.capacity_mask;
    while (true) {
      const i = _tmp;
      const idx = _tmp$2;
      const _bind = self.entries[idx];
      if (_bind === undefined) {
        return _M0DTPC16option6OptionGdE4None__;
      } else {
        const _Some = _bind;
        const _entry = _Some;
        if (_entry.hash === hash && _entry.key === key) {
          return new _M0DTPC16option6OptionGdE4Some(_entry.value);
        }
        if (i > _entry.psl) {
          return _M0DTPC16option6OptionGdE4None__;
        }
        _tmp = i + 1 | 0;
        _tmp$2 = idx + 1 & self.capacity_mask;
        continue;
      }
    }
  }
  function _M0MPB3Map3getGsRP410yangyiding15cairn_2dmeasure3src4core10FormulaDefE(self, key) {
    const hash = _M0IPC16string6StringPB4Hash4hash(key);
    let _tmp = 0;
    let _tmp$2 = hash & self.capacity_mask;
    while (true) {
      const i = _tmp;
      const idx = _tmp$2;
      const _bind = self.entries[idx];
      if (_bind === undefined) {
        return undefined;
      } else {
        const _Some = _bind;
        const _entry = _Some;
        if (_entry.hash === hash && _entry.key === key) {
          return _entry.value;
        }
        if (i > _entry.psl) {
          return undefined;
        }
        _tmp = i + 1 | 0;
        _tmp$2 = idx + 1 & self.capacity_mask;
        continue;
      }
    }
  }
  function _M0MPB3Map3getGsRPB5ArrayGdEE(self, key) {
    const hash = _M0IPC16string6StringPB4Hash4hash(key);
    let _tmp = 0;
    let _tmp$2 = hash & self.capacity_mask;
    while (true) {
      const i = _tmp;
      const idx = _tmp$2;
      const _bind = self.entries[idx];
      if (_bind === undefined) {
        return undefined;
      } else {
        const _Some = _bind;
        const _entry = _Some;
        if (_entry.hash === hash && _entry.key === key) {
          return _entry.value;
        }
        if (i > _entry.psl) {
          return undefined;
        }
        _tmp = i + 1 | 0;
        _tmp$2 = idx + 1 & self.capacity_mask;
        continue;
      }
    }
  }
  function _M0MPB3Map3getGsRP410yangyiding15cairn_2dmeasure3src4core5ValueE(self, key) {
    const hash = _M0IPC16string6StringPB4Hash4hash(key);
    let _tmp = 0;
    let _tmp$2 = hash & self.capacity_mask;
    while (true) {
      const i = _tmp;
      const idx = _tmp$2;
      const _bind = self.entries[idx];
      if (_bind === undefined) {
        return undefined;
      } else {
        const _Some = _bind;
        const _entry = _Some;
        if (_entry.hash === hash && _entry.key === key) {
          return _entry.value;
        }
        if (i > _entry.psl) {
          return undefined;
        }
        _tmp = i + 1 | 0;
        _tmp$2 = idx + 1 & self.capacity_mask;
        continue;
      }
    }
  }
  function _M0MPB3Map8containsGsRPC14json4JsonE(self, key) {
    const hash = _M0IPC16string6StringPB4Hash4hash(key);
    let _tmp = 0;
    let _tmp$2 = hash & self.capacity_mask;
    while (true) {
      const i = _tmp;
      const idx = _tmp$2;
      const _bind = self.entries[idx];
      if (_bind === undefined) {
        return false;
      } else {
        const _Some = _bind;
        const _entry = _Some;
        if (_entry.hash === hash && _entry.key === key) {
          return true;
        }
        if (i > _entry.psl) {
          return false;
        }
        _tmp = i + 1 | 0;
        _tmp$2 = idx + 1 & self.capacity_mask;
        continue;
      }
    }
  }
  function _M0MPB3Map13remove__entryGsdE(self, entry) {
    const _bind = entry.prev;
    if (_bind === -1) {
      self.head = entry.next;
    } else {
      const _tmp = self.entries;
      const _p = _bind >>> 0 < _tmp.length ? _tmp[_bind] : $oob();
      let _tmp$2;
      if (_p === undefined) {
        _tmp$2 = $panic();
      } else {
        const _p$2 = _p;
        _tmp$2 = _p$2;
      }
      _tmp$2.next = entry.next;
    }
    const _bind$2 = entry.next;
    if (_bind$2 === undefined) {
      self.tail = entry.prev;
      return;
    } else {
      const _Some = _bind$2;
      const _next = _Some;
      _next.prev = entry.prev;
      return;
    }
  }
  function _M0MPB3Map13remove__entryGsRP410yangyiding15cairn_2dmeasure3src4core10FormulaDefE(self, entry) {
    const _bind = entry.prev;
    if (_bind === -1) {
      self.head = entry.next;
    } else {
      const _tmp = self.entries;
      const _p = _bind >>> 0 < _tmp.length ? _tmp[_bind] : $oob();
      let _tmp$2;
      if (_p === undefined) {
        _tmp$2 = $panic();
      } else {
        const _p$2 = _p;
        _tmp$2 = _p$2;
      }
      _tmp$2.next = entry.next;
    }
    const _bind$2 = entry.next;
    if (_bind$2 === undefined) {
      self.tail = entry.prev;
      return;
    } else {
      const _Some = _bind$2;
      const _next = _Some;
      _next.prev = entry.prev;
      return;
    }
  }
  function _M0MPB3Map11shift__backGsdE(self, idx) {
    let _tmp = idx;
    while (true) {
      const cur = _tmp;
      const next = cur + 1 & self.capacity_mask;
      _L: {
        const _bind = self.entries[next];
        if (_bind === undefined) {
          break _L;
        } else {
          const _Some = _bind;
          const _x = _Some;
          const _x$2 = _x.psl;
          if (_x$2 === 0) {
            break _L;
          } else {
            _x.psl = _x.psl - 1 | 0;
            _M0MPB3Map10set__entryGsdE(self, _x, cur);
            _tmp = next;
            continue;
          }
        }
      }
      self.entries[cur] = undefined;
      return;
    }
  }
  function _M0MPB3Map11shift__backGsRP410yangyiding15cairn_2dmeasure3src4core10FormulaDefE(self, idx) {
    let _tmp = idx;
    while (true) {
      const cur = _tmp;
      const next = cur + 1 & self.capacity_mask;
      _L: {
        const _bind = self.entries[next];
        if (_bind === undefined) {
          break _L;
        } else {
          const _Some = _bind;
          const _x = _Some;
          const _x$2 = _x.psl;
          if (_x$2 === 0) {
            break _L;
          } else {
            _x.psl = _x.psl - 1 | 0;
            _M0MPB3Map10set__entryGsRPC14json4JsonE(self, _x, cur);
            _tmp = next;
            continue;
          }
        }
      }
      self.entries[cur] = undefined;
      return;
    }
  }
  function _M0MPB3Map18remove__with__hashGsdE(self, key, hash) {
    let _tmp = 0;
    let _tmp$2 = hash & self.capacity_mask;
    while (true) {
      const i = _tmp;
      const idx = _tmp$2;
      const _bind = self.entries[idx];
      if (_bind === undefined) {
        return;
      } else {
        const _Some = _bind;
        const _entry = _Some;
        if (_entry.hash === hash && _entry.key === key) {
          _M0MPB3Map13remove__entryGsdE(self, _entry);
          _M0MPB3Map11shift__backGsdE(self, idx);
          self.size = self.size - 1 | 0;
          return;
        }
        if (i > _entry.psl) {
          return;
        }
        _tmp = i + 1 | 0;
        _tmp$2 = idx + 1 & self.capacity_mask;
        continue;
      }
    }
  }
  function _M0MPB3Map18remove__with__hashGsRP410yangyiding15cairn_2dmeasure3src4core10FormulaDefE(self, key, hash) {
    let _tmp = 0;
    let _tmp$2 = hash & self.capacity_mask;
    while (true) {
      const i = _tmp;
      const idx = _tmp$2;
      const _bind = self.entries[idx];
      if (_bind === undefined) {
        return;
      } else {
        const _Some = _bind;
        const _entry = _Some;
        if (_entry.hash === hash && _entry.key === key) {
          _M0MPB3Map13remove__entryGsRP410yangyiding15cairn_2dmeasure3src4core10FormulaDefE(self, _entry);
          _M0MPB3Map11shift__backGsRP410yangyiding15cairn_2dmeasure3src4core10FormulaDefE(self, idx);
          self.size = self.size - 1 | 0;
          return;
        }
        if (i > _entry.psl) {
          return;
        }
        _tmp = i + 1 | 0;
        _tmp$2 = idx + 1 & self.capacity_mask;
        continue;
      }
    }
  }
  function _M0MPB3Map18remove__with__hashGsRP410yangyiding15cairn_2dmeasure3src4core5ValueE(self, key, hash) {
    let _tmp = 0;
    let _tmp$2 = hash & self.capacity_mask;
    while (true) {
      const i = _tmp;
      const idx = _tmp$2;
      const _bind = self.entries[idx];
      if (_bind === undefined) {
        return;
      } else {
        const _Some = _bind;
        const _entry = _Some;
        if (_entry.hash === hash && _entry.key === key) {
          _M0MPB3Map13remove__entryGsRP410yangyiding15cairn_2dmeasure3src4core10FormulaDefE(self, _entry);
          _M0MPB3Map11shift__backGsRP410yangyiding15cairn_2dmeasure3src4core10FormulaDefE(self, idx);
          self.size = self.size - 1 | 0;
          return;
        }
        if (i > _entry.psl) {
          return;
        }
        _tmp = i + 1 | 0;
        _tmp$2 = idx + 1 & self.capacity_mask;
        continue;
      }
    }
  }
  function _M0MPB3Map6removeGsdE(self, key) {
    _M0MPB3Map18remove__with__hashGsdE(self, key, _M0IPC16string6StringPB4Hash4hash(key));
  }
  function _M0MPB3Map6removeGsRP410yangyiding15cairn_2dmeasure3src4core10FormulaDefE(self, key) {
    _M0MPB3Map18remove__with__hashGsRP410yangyiding15cairn_2dmeasure3src4core10FormulaDefE(self, key, _M0IPC16string6StringPB4Hash4hash(key));
  }
  function _M0MPB3Map6removeGsRP410yangyiding15cairn_2dmeasure3src4core5ValueE(self, key) {
    _M0MPB3Map18remove__with__hashGsRP410yangyiding15cairn_2dmeasure3src4core5ValueE(self, key, _M0IPC16string6StringPB4Hash4hash(key));
  }
  function _M0MPB3Map4iterGsRPC14json4JsonE(self) {
    const curr_entry = new _M0TPB8MutLocalGORPB5EntryGsRPC14json4JsonEE(self.head);
    const len = self.size;
    const remaining = new _M0TPB8MutLocalGiE(len);
    return _M0MPB4Iter4IterGUsRPC14json4JsonEE(() => {
      _L: {
        if (remaining.val > 0) {
          const _bind = curr_entry.val;
          if (_bind === undefined) {
            break _L;
          } else {
            const _Some = _bind;
            const _x = _Some;
            const _key = _x.key;
            const _value = _x.value;
            const _next = _x.next;
            curr_entry.val = _next;
            remaining.val = remaining.val - 1 | 0;
            return { _0: _key, _1: _value };
          }
        } else {
          break _L;
        }
      }
      return undefined;
    }, len);
  }
  function _M0MPB3Map4iterGsdE(self) {
    const curr_entry = new _M0TPB8MutLocalGORPB5EntryGsdEE(self.head);
    const len = self.size;
    const remaining = new _M0TPB8MutLocalGiE(len);
    return _M0MPB4Iter4IterGUsRPC14json4JsonEE(() => {
      _L: {
        if (remaining.val > 0) {
          const _bind = curr_entry.val;
          if (_bind === undefined) {
            break _L;
          } else {
            const _Some = _bind;
            const _x = _Some;
            const _key = _x.key;
            const _value = _x.value;
            const _next = _x.next;
            curr_entry.val = _next;
            remaining.val = remaining.val - 1 | 0;
            return { _0: _key, _1: _value };
          }
        } else {
          break _L;
        }
      }
      return undefined;
    }, len);
  }
  function _M0MPB3Map5iter2GsRPC14json4JsonE(self) {
    return _M0MPB3Map4iterGsRPC14json4JsonE(self);
  }
  function _M0MPB3Map9to__arrayGsdE(self) {
    const arr = _M0MPC15array5Array13Array_2einnerGUsdEE(self.size);
    let _tmp = self.head;
    while (true) {
      const x = _tmp;
      if (x === undefined) {
        break;
      } else {
        const _Some = x;
        const _x = _Some;
        const _key = _x.key;
        const _value = _x.value;
        const _next = _x.next;
        _M0MPC15array5Array4pushGRPB5ArrayGdEE(arr, { _0: _key, _1: _value });
        _tmp = _next;
        continue;
      }
    }
    return arr;
  }
  function _M0MPB3Map4copyGsdE(self) {
    const _bind = self.capacity;
    const _bind$2 = $make_array_len_and_init(self.capacity, undefined);
    const _bind$3 = self.size;
    const _bind$4 = self.capacity_mask;
    const _bind$5 = self.grow_at;
    const _bind$6 = undefined;
    const _bind$7 = self.tail;
    const other = new _M0TPB3MapGsdE(_bind$2, _bind$3, _bind, _bind$4, _bind$5, _bind$6, _bind$7);
    if (self.size === 0) {
      return other;
    }
    const _tmp = self.entries;
    const _tmp$2 = self.tail;
    const _bind$8 = _tmp$2 >>> 0 < _tmp.length ? _tmp[_tmp$2] : $oob();
    if (_bind$8 === undefined) {
      return $panic();
    } else {
      const _Some = _bind$8;
      const _last = _Some;
      let _tmp$3 = _last;
      let _tmp$4 = self.tail;
      let _tmp$5 = undefined;
      while (true) {
        const entry = _tmp$3;
        const idx = _tmp$4;
        const next = _tmp$5;
        const _prev = entry.prev;
        const _psl = entry.psl;
        const _hash = entry.hash;
        const _key = entry.key;
        const _value = entry.value;
        const new_entry = new _M0TPB5EntryGsdE(_prev, next, _psl, _hash, _key, _value);
        const _tmp$6 = other.entries;
        if (idx >>> 0 < _tmp$6.length) {
          _tmp$6[idx] = new_entry;
        } else {
          $oob();
        }
        if (_prev !== -1) {
          const _tmp$7 = self.entries;
          const _p = _prev >>> 0 < _tmp$7.length ? _tmp$7[_prev] : $oob();
          if (_p === undefined) {
            _tmp$3 = $panic();
          } else {
            const _p$2 = _p;
            _tmp$3 = _p$2;
          }
          _tmp$4 = _prev;
          _tmp$5 = new_entry;
          continue;
        } else {
          other.head = new_entry;
          break;
        }
      }
      return other;
    }
  }
  function _M0MPB5Iter24nextGsRPC14json4JsonE(self) {
    return _M0MPB4Iter4nextGUsRPC14json4JsonEE(self);
  }
  function _M0IPC16string6StringPB4Hash4hash(self) {
    let acc = (_M0FPB4seed >>> 0) + (374761393 >>> 0) | 0;
    const _bind = self.length;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind) {
        const cu = self.charCodeAt(_);
        acc = (acc >>> 0) + (4 >>> 0) | 0;
        acc = _M0FPB13consume4__acc(acc, cu);
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return _M0FPB13finalize__acc(acc);
  }
  function _M0MPC16double6Double5round(_tmp) {
    return Math.round(_tmp);
  }
  function _M0IPC16double6DoublePB4Show10to__string(self) {
    return String(self);
  }
  function _M0MPC15array12MutArrayView4swapGUisEE(arr, i, j) {
    const temp = arr.buf[arr.start + i | 0];
    arr.buf[arr.start + i | 0] = arr.buf[arr.start + j | 0];
    arr.buf[arr.start + j | 0] = temp;
  }
  function _M0MPC15array12MutArrayView4swapGdE(arr, i, j) {
    const temp = arr.buf[arr.start + i | 0];
    arr.buf[arr.start + i | 0] = arr.buf[arr.start + j | 0];
    arr.buf[arr.start + j | 0] = temp;
  }
  function _M0MPC15array12MutArrayView5sliceGUisEE(arr, start, end) {
    const _bind = arr.end - arr.start | 0;
    if (start < 0 || (start > end || end > _bind)) {
      $panic();
    }
    return new _M0TPB12MutArrayViewGUisEE(arr.buf, start + arr.start | 0, end + arr.start | 0);
  }
  function _M0MPC15array12MutArrayView5sliceGdE(arr, start, end) {
    const _bind = arr.end - arr.start | 0;
    if (start < 0 || (start > end || end > _bind)) {
      $panic();
    }
    return new _M0TPB12MutArrayViewGdE(arr.buf, start + arr.start | 0, end + arr.start | 0);
  }
  function _M0MPC15array12MutArrayView14rev__in__placeGUisEE(arr) {
    const len = arr.end - arr.start | 0;
    const mid_len = len / 2 | 0;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < mid_len) {
        const j = (len - i | 0) - 1 | 0;
        const temp = arr.buf[arr.start + i | 0];
        arr.buf[arr.start + i | 0] = arr.buf[arr.start + j | 0];
        arr.buf[arr.start + j | 0] = temp;
        _tmp = i + 1 | 0;
        continue;
      } else {
        return;
      }
    }
  }
  function _M0MPC15array12MutArrayView14rev__in__placeGdE(arr) {
    const len = arr.end - arr.start | 0;
    const mid_len = len / 2 | 0;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < mid_len) {
        const j = (len - i | 0) - 1 | 0;
        const temp = arr.buf[arr.start + i | 0];
        arr.buf[arr.start + i | 0] = arr.buf[arr.start + j | 0];
        arr.buf[arr.start + j | 0] = temp;
        _tmp = i + 1 | 0;
        continue;
      } else {
        return;
      }
    }
  }
  function _M0FPB17fixed__get__limit(len) {
    let _tmp = len;
    let _tmp$2 = 0;
    while (true) {
      const len$2 = _tmp;
      const limit = _tmp$2;
      if (len$2 > 0) {
        _tmp = len$2 / 2 | 0;
        _tmp$2 = limit + 1 | 0;
        continue;
      } else {
        return limit;
      }
    }
  }
  function _M0FPB19fixed__bubble__sortGdE(arr) {
    const _bind = arr.end - arr.start | 0;
    let _tmp = 1;
    while (true) {
      const i = _tmp;
      if (i < _bind) {
        let _tmp$2 = i;
        while (true) {
          const j = _tmp$2;
          if (j > 0 && arr.buf[arr.start + (j - 1 | 0) | 0] > arr.buf[arr.start + j | 0]) {
            _M0MPC15array12MutArrayView4swapGdE(arr, j, j - 1 | 0);
            _tmp$2 = j - 1 | 0;
            continue;
          } else {
            break;
          }
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        return;
      }
    }
  }
  function _M0FPB20fixed__choose__pivotN7sort__2S2136GdE(arr, swaps, a, b) {
    if (arr.buf[arr.start + a | 0] > arr.buf[arr.start + b | 0]) {
      _M0MPC15array12MutArrayView4swapGdE(arr, a, b);
      swaps.val = swaps.val + 1 | 0;
      return;
    } else {
      return;
    }
  }
  function _M0FPB20fixed__choose__pivotN7sort__3S2137GdE(arr, swaps, a, b, c) {
    _M0FPB20fixed__choose__pivotN7sort__2S2136GdE(arr, swaps, a, b);
    _M0FPB20fixed__choose__pivotN7sort__2S2136GdE(arr, swaps, b, c);
    _M0FPB20fixed__choose__pivotN7sort__2S2136GdE(arr, swaps, a, b);
  }
  function _M0FPB20fixed__choose__pivotGdE(arr) {
    const len = arr.end - arr.start | 0;
    const swaps = new _M0TPB8MutLocalGiE(0);
    const b = Math.imul(len / 4 | 0, 2) | 0;
    if (len >= 8) {
      const a = Math.imul(len / 4 | 0, 1) | 0;
      const c = Math.imul(len / 4 | 0, 3) | 0;
      if (len > 50) {
        _M0FPB20fixed__choose__pivotN7sort__3S2137GdE(arr, swaps, a - 1 | 0, a, a + 1 | 0);
        _M0FPB20fixed__choose__pivotN7sort__3S2137GdE(arr, swaps, b - 1 | 0, b, b + 1 | 0);
        _M0FPB20fixed__choose__pivotN7sort__3S2137GdE(arr, swaps, c - 1 | 0, c, c + 1 | 0);
      }
      _M0FPB20fixed__choose__pivotN7sort__3S2137GdE(arr, swaps, a, b, c);
    }
    if (swaps.val === 12) {
      _M0MPC15array12MutArrayView14rev__in__placeGdE(arr);
      return { _0: (len - b | 0) - 1 | 0, _1: true };
    } else {
      return { _0: b, _1: swaps.val === 0 };
    }
  }
  function _M0FPB17fixed__sift__downGdE(arr, index) {
    const len = arr.end - arr.start | 0;
    const half = len / 2 | 0;
    let _tmp = index;
    while (true) {
      const index$2 = _tmp;
      if (index$2 < half) {
        const left = (Math.imul(index$2, 2) | 0) + 1 | 0;
        const right = left + 1 | 0;
        const child = right < len && arr.buf[arr.start + left | 0] < arr.buf[arr.start + right | 0] ? right : left;
        if (arr.buf[arr.start + index$2 | 0] >= arr.buf[arr.start + child | 0]) {
          return undefined;
        }
        _M0MPC15array12MutArrayView4swapGdE(arr, index$2, child);
        _tmp = child;
        continue;
      } else {
        return;
      }
    }
  }
  function _M0FPB17fixed__heap__sortGdE(arr) {
    const len = arr.end - arr.start | 0;
    const _bind = len / 2 | 0;
    let _tmp = _bind - 1 | 0;
    let _tmp$2 = _bind > 0;
    while (true) {
      const i = _tmp;
      const _more = _tmp$2;
      if (_more) {
        _M0FPB17fixed__sift__downGdE(arr, i);
        _tmp = i - 1 | 0;
        _tmp$2 = i > 0;
        continue;
      } else {
        break;
      }
    }
    let _tmp$3 = len - 1 | 0;
    let _tmp$4 = len > 1;
    while (true) {
      const i = _tmp$3;
      const _more = _tmp$4;
      if (_more) {
        _M0MPC15array12MutArrayView4swapGdE(arr, 0, i);
        _M0FPB17fixed__sift__downGdE(_M0MPC15array12MutArrayView5sliceGdE(arr, 0, i), 0);
        _tmp$3 = i - 1 | 0;
        _tmp$4 = i > 1;
        continue;
      } else {
        return;
      }
    }
  }
  function _M0FPB16fixed__partitionGdE(arr, pivot_index) {
    _M0MPC15array12MutArrayView4swapGdE(arr, pivot_index, (arr.end - arr.start | 0) - 1 | 0);
    const pivot = arr.buf[arr.start + ((arr.end - arr.start | 0) - 1 | 0) | 0];
    const _bind = (arr.end - arr.start | 0) - 1 | 0;
    let _tmp = 0;
    let _tmp$2 = 0;
    let _tmp$3 = true;
    while (true) {
      const j = _tmp;
      const i = _tmp$2;
      const partitioned = _tmp$3;
      if (j < _bind) {
        if (arr.buf[arr.start + j | 0] < pivot) {
          if (i !== j) {
            _M0MPC15array12MutArrayView4swapGdE(arr, i, j);
            _tmp = j + 1 | 0;
            _tmp$2 = i + 1 | 0;
            _tmp$3 = false;
            continue;
          } else {
            _tmp = j + 1 | 0;
            _tmp$2 = i + 1 | 0;
            continue;
          }
        } else {
          _tmp = j + 1 | 0;
          continue;
        }
      } else {
        _M0MPC15array12MutArrayView4swapGdE(arr, i, (arr.end - arr.start | 0) - 1 | 0);
        return { _0: i, _1: partitioned };
      }
    }
  }
  function _M0FPB24fixed__try__bubble__sortGdE(arr) {
    const _bind = arr.end - arr.start | 0;
    let _tmp = 1;
    let _tmp$2 = 0;
    while (true) {
      const i = _tmp;
      const tries = _tmp$2;
      if (i < _bind) {
        let sorted;
        let _tmp$3 = i;
        let _tmp$4 = true;
        while (true) {
          const j = _tmp$3;
          const sorted$2 = _tmp$4;
          if (j > 0 && arr.buf[arr.start + (j - 1 | 0) | 0] > arr.buf[arr.start + j | 0]) {
            _M0MPC15array12MutArrayView4swapGdE(arr, j, j - 1 | 0);
            _tmp$3 = j - 1 | 0;
            _tmp$4 = false;
            continue;
          } else {
            sorted = sorted$2;
            break;
          }
        }
        if (!sorted) {
          const tries$2 = tries + 1 | 0;
          if (tries$2 > 8) {
            return false;
          }
          _tmp = i + 1 | 0;
          _tmp$2 = tries$2;
          continue;
        } else {
          _tmp = i + 1 | 0;
          continue;
        }
      } else {
        return true;
      }
    }
  }
  function _M0FPB18fixed__quick__sortGdE(arr, pred, limit) {
    let _tmp = limit;
    let _tmp$2 = arr;
    let _tmp$3 = pred;
    let _tmp$4 = true;
    let _tmp$5 = true;
    while (true) {
      const limit$2 = _tmp;
      const arr$2 = _tmp$2;
      const pred$2 = _tmp$3;
      const was_partitioned = _tmp$4;
      const balanced = _tmp$5;
      const len = arr$2.end - arr$2.start | 0;
      if (len <= 16) {
        if (len >= 2) {
          _M0FPB19fixed__bubble__sortGdE(arr$2);
        }
        return undefined;
      }
      if (limit$2 === 0) {
        _M0FPB17fixed__heap__sortGdE(arr$2);
        return undefined;
      }
      const _bind = _M0FPB20fixed__choose__pivotGdE(arr$2);
      const _pivot_index = _bind._0;
      const _likely_sorted = _bind._1;
      if (was_partitioned && (balanced && _likely_sorted)) {
        if (_M0FPB24fixed__try__bubble__sortGdE(arr$2)) {
          return undefined;
        }
      }
      const _bind$2 = _M0FPB16fixed__partitionGdE(arr$2, _pivot_index);
      const _pivot = _bind$2._0;
      const _partitioned = _bind$2._1;
      const _p = len - _pivot | 0;
      const balanced$2 = (_pivot > _p ? _p : _pivot) >= (len / 8 | 0);
      const limit$3 = !balanced$2 ? limit$2 - 1 | 0 : limit$2;
      if (pred$2.$tag === 1) {
        const _Some = pred$2;
        const _p$2 = _Some._0;
        if (_p$2 === arr$2.buf[arr$2.start + _pivot | 0]) {
          let i;
          let _tmp$6 = _pivot;
          while (true) {
            const i$2 = _tmp$6;
            if (i$2 < len && _p$2 === arr$2.buf[arr$2.start + i$2 | 0]) {
              _tmp$6 = i$2 + 1 | 0;
              continue;
            } else {
              i = i$2;
              break;
            }
          }
          _tmp = limit$3;
          _tmp$2 = _M0MPC15array12MutArrayView5sliceGdE(arr$2, i, len);
          _tmp$4 = _partitioned;
          _tmp$5 = balanced$2;
          continue;
        }
      }
      const left = _M0MPC15array12MutArrayView5sliceGdE(arr$2, 0, _pivot);
      const right = _M0MPC15array12MutArrayView5sliceGdE(arr$2, _pivot + 1 | 0, len);
      if ((left.end - left.start | 0) < (right.end - right.start | 0)) {
        _M0FPB18fixed__quick__sortGdE(left, pred$2, limit$3);
        _tmp = limit$3;
        _tmp$2 = right;
        _tmp$3 = new _M0DTPC16option6OptionGdE4Some(arr$2.buf[arr$2.start + _pivot | 0]);
        _tmp$4 = _partitioned;
        _tmp$5 = balanced$2;
        continue;
      } else {
        _M0FPB18fixed__quick__sortGdE(right, new _M0DTPC16option6OptionGdE4Some(arr$2.buf[arr$2.start + _pivot | 0]), limit$3);
        _tmp = limit$3;
        _tmp$2 = left;
        _tmp$4 = _partitioned;
        _tmp$5 = balanced$2;
        continue;
      }
    }
  }
  function _M0MPC15array12MutArrayView4sortGdE(self) {
    _M0FPB18fixed__quick__sortGdE(self, _M0DTPC16option6OptionGdE4None__, _M0FPB17fixed__get__limit(self.end - self.start | 0));
  }
  function _M0FPB23fixed__bubble__sort__byGUisEE(arr, cmp) {
    const _bind = arr.end - arr.start | 0;
    let _tmp = 1;
    while (true) {
      const i = _tmp;
      if (i < _bind) {
        let _tmp$2 = i;
        while (true) {
          const j = _tmp$2;
          if (j > 0 && cmp(arr.buf[arr.start + (j - 1 | 0) | 0], arr.buf[arr.start + j | 0]) > 0) {
            _M0MPC15array12MutArrayView4swapGUisEE(arr, j, j - 1 | 0);
            _tmp$2 = j - 1 | 0;
            continue;
          } else {
            break;
          }
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        return;
      }
    }
  }
  function _M0FPB24fixed__choose__pivot__byN7sort__2S2229GUisEE(arr, cmp, swaps, a, b) {
    if (cmp(arr.buf[arr.start + a | 0], arr.buf[arr.start + b | 0]) > 0) {
      _M0MPC15array12MutArrayView4swapGUisEE(arr, a, b);
      swaps.val = swaps.val + 1 | 0;
      return;
    } else {
      return;
    }
  }
  function _M0FPB24fixed__choose__pivot__byN7sort__3S2230GUisEE(arr, cmp, swaps, a, b, c) {
    _M0FPB24fixed__choose__pivot__byN7sort__2S2229GUisEE(arr, cmp, swaps, a, b);
    _M0FPB24fixed__choose__pivot__byN7sort__2S2229GUisEE(arr, cmp, swaps, b, c);
    _M0FPB24fixed__choose__pivot__byN7sort__2S2229GUisEE(arr, cmp, swaps, a, b);
  }
  function _M0FPB24fixed__choose__pivot__byGUisEE(arr, cmp) {
    const len = arr.end - arr.start | 0;
    const swaps = new _M0TPB8MutLocalGiE(0);
    const b = Math.imul(len / 4 | 0, 2) | 0;
    if (len >= 8) {
      const a = Math.imul(len / 4 | 0, 1) | 0;
      const c = Math.imul(len / 4 | 0, 3) | 0;
      if (len > 50) {
        _M0FPB24fixed__choose__pivot__byN7sort__3S2230GUisEE(arr, cmp, swaps, a - 1 | 0, a, a + 1 | 0);
        _M0FPB24fixed__choose__pivot__byN7sort__3S2230GUisEE(arr, cmp, swaps, b - 1 | 0, b, b + 1 | 0);
        _M0FPB24fixed__choose__pivot__byN7sort__3S2230GUisEE(arr, cmp, swaps, c - 1 | 0, c, c + 1 | 0);
      }
      _M0FPB24fixed__choose__pivot__byN7sort__3S2230GUisEE(arr, cmp, swaps, a, b, c);
    }
    if (swaps.val === 12) {
      _M0MPC15array12MutArrayView14rev__in__placeGUisEE(arr);
      return { _0: (len - b | 0) - 1 | 0, _1: true };
    } else {
      return { _0: b, _1: swaps.val === 0 };
    }
  }
  function _M0FPB21fixed__sift__down__byGUisEE(arr, index, cmp) {
    const len = arr.end - arr.start | 0;
    const half = len / 2 | 0;
    let _tmp = index;
    while (true) {
      const index$2 = _tmp;
      if (index$2 < half) {
        const left = (Math.imul(index$2, 2) | 0) + 1 | 0;
        const right = left + 1 | 0;
        const child = right < len && cmp(arr.buf[arr.start + left | 0], arr.buf[arr.start + right | 0]) < 0 ? right : left;
        if (cmp(arr.buf[arr.start + index$2 | 0], arr.buf[arr.start + child | 0]) >= 0) {
          return undefined;
        }
        _M0MPC15array12MutArrayView4swapGUisEE(arr, index$2, child);
        _tmp = child;
        continue;
      } else {
        return;
      }
    }
  }
  function _M0FPB21fixed__heap__sort__byGUisEE(arr, cmp) {
    const len = arr.end - arr.start | 0;
    const _bind = len / 2 | 0;
    let _tmp = _bind - 1 | 0;
    let _tmp$2 = _bind > 0;
    while (true) {
      const i = _tmp;
      const _more = _tmp$2;
      if (_more) {
        _M0FPB21fixed__sift__down__byGUisEE(arr, i, cmp);
        _tmp = i - 1 | 0;
        _tmp$2 = i > 0;
        continue;
      } else {
        break;
      }
    }
    let _tmp$3 = len - 1 | 0;
    let _tmp$4 = len > 1;
    while (true) {
      const i = _tmp$3;
      const _more = _tmp$4;
      if (_more) {
        _M0MPC15array12MutArrayView4swapGUisEE(arr, 0, i);
        _M0FPB21fixed__sift__down__byGUisEE(_M0MPC15array12MutArrayView5sliceGUisEE(arr, 0, i), 0, cmp);
        _tmp$3 = i - 1 | 0;
        _tmp$4 = i > 1;
        continue;
      } else {
        return;
      }
    }
  }
  function _M0FPB20fixed__partition__byGUisEE(arr, cmp, pivot_index) {
    _M0MPC15array12MutArrayView4swapGUisEE(arr, pivot_index, (arr.end - arr.start | 0) - 1 | 0);
    const pivot = arr.buf[arr.start + ((arr.end - arr.start | 0) - 1 | 0) | 0];
    const _bind = (arr.end - arr.start | 0) - 1 | 0;
    let _tmp = 0;
    let _tmp$2 = 0;
    let _tmp$3 = true;
    while (true) {
      const j = _tmp;
      const i = _tmp$2;
      const partitioned = _tmp$3;
      if (j < _bind) {
        if (cmp(arr.buf[arr.start + j | 0], pivot) < 0) {
          if (i !== j) {
            _M0MPC15array12MutArrayView4swapGUisEE(arr, i, j);
            _tmp = j + 1 | 0;
            _tmp$2 = i + 1 | 0;
            _tmp$3 = false;
            continue;
          } else {
            _tmp = j + 1 | 0;
            _tmp$2 = i + 1 | 0;
            continue;
          }
        } else {
          _tmp = j + 1 | 0;
          continue;
        }
      } else {
        _M0MPC15array12MutArrayView4swapGUisEE(arr, i, (arr.end - arr.start | 0) - 1 | 0);
        return { _0: i, _1: partitioned };
      }
    }
  }
  function _M0FPB28fixed__try__bubble__sort__byGUisEE(arr, cmp) {
    const _bind = arr.end - arr.start | 0;
    let _tmp = 1;
    let _tmp$2 = 0;
    while (true) {
      const i = _tmp;
      const tries = _tmp$2;
      if (i < _bind) {
        let sorted;
        let _tmp$3 = i;
        let _tmp$4 = true;
        while (true) {
          const j = _tmp$3;
          const sorted$2 = _tmp$4;
          if (j > 0 && cmp(arr.buf[arr.start + (j - 1 | 0) | 0], arr.buf[arr.start + j | 0]) > 0) {
            _M0MPC15array12MutArrayView4swapGUisEE(arr, j, j - 1 | 0);
            _tmp$3 = j - 1 | 0;
            _tmp$4 = false;
            continue;
          } else {
            sorted = sorted$2;
            break;
          }
        }
        if (!sorted) {
          const tries$2 = tries + 1 | 0;
          if (tries$2 > 8) {
            return false;
          }
          _tmp = i + 1 | 0;
          _tmp$2 = tries$2;
          continue;
        } else {
          _tmp = i + 1 | 0;
          continue;
        }
      } else {
        return true;
      }
    }
  }
  function _M0FPB22fixed__quick__sort__byGUisEE(arr, cmp, pred, limit) {
    let _tmp = limit;
    let _tmp$2 = arr;
    let _tmp$3 = pred;
    let _tmp$4 = true;
    let _tmp$5 = true;
    while (true) {
      const limit$2 = _tmp;
      const arr$2 = _tmp$2;
      const pred$2 = _tmp$3;
      const was_partitioned = _tmp$4;
      const balanced = _tmp$5;
      const len = arr$2.end - arr$2.start | 0;
      if (len <= 16) {
        if (len >= 2) {
          _M0FPB23fixed__bubble__sort__byGUisEE(arr$2, cmp);
        }
        return undefined;
      }
      if (limit$2 === 0) {
        _M0FPB21fixed__heap__sort__byGUisEE(arr$2, cmp);
        return undefined;
      }
      const _bind = _M0FPB24fixed__choose__pivot__byGUisEE(arr$2, cmp);
      const _pivot_index = _bind._0;
      const _likely_sorted = _bind._1;
      if (was_partitioned && (balanced && _likely_sorted)) {
        if (_M0FPB28fixed__try__bubble__sort__byGUisEE(arr$2, cmp)) {
          return undefined;
        }
      }
      const _bind$2 = _M0FPB20fixed__partition__byGUisEE(arr$2, cmp, _pivot_index);
      const _pivot = _bind$2._0;
      const _partitioned = _bind$2._1;
      const _p = len - _pivot | 0;
      const balanced$2 = (_pivot > _p ? _p : _pivot) >= (len / 8 | 0);
      const limit$3 = !balanced$2 ? limit$2 - 1 | 0 : limit$2;
      if (pred$2 === undefined) {
      } else {
        const _Some = pred$2;
        const _p$2 = _Some;
        if (cmp(_p$2, arr$2.buf[arr$2.start + _pivot | 0]) === 0) {
          let i;
          let _tmp$6 = _pivot;
          while (true) {
            const i$2 = _tmp$6;
            if (i$2 < len && cmp(_p$2, arr$2.buf[arr$2.start + i$2 | 0]) === 0) {
              _tmp$6 = i$2 + 1 | 0;
              continue;
            } else {
              i = i$2;
              break;
            }
          }
          _tmp = limit$3;
          _tmp$2 = _M0MPC15array12MutArrayView5sliceGUisEE(arr$2, i, len);
          _tmp$4 = _partitioned;
          _tmp$5 = balanced$2;
          continue;
        }
      }
      const left = _M0MPC15array12MutArrayView5sliceGUisEE(arr$2, 0, _pivot);
      const right = _M0MPC15array12MutArrayView5sliceGUisEE(arr$2, _pivot + 1 | 0, len);
      if ((left.end - left.start | 0) < (right.end - right.start | 0)) {
        _M0FPB22fixed__quick__sort__byGUisEE(left, cmp, pred$2, limit$3);
        _tmp = limit$3;
        _tmp$2 = right;
        _tmp$3 = arr$2.buf[arr$2.start + _pivot | 0];
        _tmp$4 = _partitioned;
        _tmp$5 = balanced$2;
        continue;
      } else {
        _M0FPB22fixed__quick__sort__byGUisEE(right, cmp, arr$2.buf[arr$2.start + _pivot | 0], limit$3);
        _tmp = limit$3;
        _tmp$2 = left;
        _tmp$4 = _partitioned;
        _tmp$5 = balanced$2;
        continue;
      }
    }
  }
  function _M0MPC15array12MutArrayView8sort__byGUisEE(self, cmp) {
    _M0FPB22fixed__quick__sort__byGUisEE(self, cmp, undefined, _M0FPB17fixed__get__limit(self.end - self.start | 0));
  }
  function _M0MPC15array5Array4sortGdE(self) {
    const _bind = self.len;
    _M0MPC15array12MutArrayView4sortGdE(new _M0TPB12MutArrayViewGdE(self.buf, 0, _bind));
  }
  function _M0MPC15array5Array8sort__byGUisEE(self, cmp) {
    const _bind = self.len;
    _M0MPC15array12MutArrayView8sort__byGUisEE(new _M0TPB12MutArrayViewGUisEE(self.buf, 0, _bind), cmp);
  }
  function _M0MPC15array5Array12unsafe__blitGRPC16bigint6BigIntE(dst, dst_offset, src, src_offset, len) {
    _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGORP410yangyiding15cairn_2dmeasure3src4core5ValueEE(dst.buf, dst_offset, src.buf, src_offset, len);
  }
  function _M0MPC15array5Array12unsafe__blitGRP410yangyiding15cairn_2dmeasure3src4core8UnitAtomE(dst, dst_offset, src, src_offset, len) {
    _M0MPC15array10FixedArray12unsafe__blitGRPB17UnsafeMaybeUninitGUsdEEE(dst.buf, dst_offset, src.buf, src_offset, len);
  }
  function _M0MPC15array5Array4makeGlE(len, elem) {
    const arr = _M0MPC15array5Array20unsafe__make__uninitGlE(len);
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < len) {
        arr.buf[i] = elem;
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return arr;
  }
  function _M0MPC15array5Array4makeGiE(len, elem) {
    const arr = _M0MPC15array5Array20unsafe__make__uninitGiE(len);
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < len) {
        arr.buf[i] = elem;
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return arr;
  }
  function _M0MPC15array5Array3popGRP410yangyiding15cairn_2dmeasure3src4core9BIntervalE(self) {
    const len = self.len;
    if (len === 0) {
      return undefined;
    } else {
      const index = len - 1 | 0;
      const v = self.buf[index];
      self.len = index;
      return v;
    }
  }
  function _M0MPC15array5Array4copyGRPC16bigint6BigIntE(self) {
    const len = self.len;
    if (len === 0) {
      return new _M0TPB5ArrayGRPC16bigint6BigIntE([], 0);
    }
    const arr = _M0MPC15array5Array20unsafe__make__uninitGRPC16bigint6BigIntE(len);
    _M0MPC15array5Array12unsafe__blitGRPC16bigint6BigIntE(arr, 0, self, 0, len);
    return arr;
  }
  function _M0MPC15array5Array4copyGRP410yangyiding15cairn_2dmeasure3src4core8UnitAtomE(self) {
    const len = self.len;
    if (len === 0) {
      return new _M0TPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core8UnitAtomE([], 0);
    }
    const arr = _M0MPC15array5Array20unsafe__make__uninitGlE(len);
    _M0MPC15array5Array12unsafe__blitGRP410yangyiding15cairn_2dmeasure3src4core8UnitAtomE(arr, 0, self, 0, len);
    return arr;
  }
  function _M0MPC15array5Array8containsGsE(self, value) {
    const _bind = self.len;
    const _bind$2 = self.buf;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind) {
        const v = _bind$2[_];
        if (v === value) {
          return true;
        }
        _tmp = _ + 1 | 0;
        continue;
      } else {
        return false;
      }
    }
  }
  function _M0MPC15array5Array4joinGsE(self, separator) {
    return _M0MPC15array9ArrayView4joinGsE(new _M0TPB9ArrayViewGsE(self.buf, 0, self.len), separator);
  }
  function _M0FPC28internal7strconv10range__errGuE() {
    return new _M0DTPC16result6ResultGuRPB7FailureE3Err(new _M0DTPC15error5Error48moonbitlang_2fcore_2fbuiltin_2eFailure_2eFailure(_M0FPC28internal7strconv15range__err__str));
  }
  function _M0FPC28internal7strconv11syntax__errGRPC16string10StringViewE() {
    return new _M0DTPC16result6ResultGRPC16string10StringViewRPB7FailureE3Err(new _M0DTPC15error5Error48moonbitlang_2fcore_2fbuiltin_2eFailure_2eFailure(_M0FPC28internal7strconv16syntax__err__str));
  }
  function _M0FPC28internal7strconv11syntax__errGORPC28internal7strconv6NumberE() {
    return new _M0DTPC16result6ResultGORPC28internal7strconv6NumberRPB7FailureE3Err(new _M0DTPC15error5Error48moonbitlang_2fcore_2fbuiltin_2eFailure_2eFailure(_M0FPC28internal7strconv16syntax__err__str));
  }
  function _M0FPC28internal7strconv11syntax__errGuE() {
    return new _M0DTPC16result6ResultGuRPB7FailureE3Err(new _M0DTPC15error5Error48moonbitlang_2fcore_2fbuiltin_2eFailure_2eFailure(_M0FPC28internal7strconv16syntax__err__str));
  }
  function _M0FPC28internal7strconv11syntax__errGdE() {
    return new _M0DTPC16result6ResultGdRPB7FailureE3Err(new _M0DTPC15error5Error48moonbitlang_2fcore_2fbuiltin_2eFailure_2eFailure(_M0FPC28internal7strconv16syntax__err__str));
  }
  function _M0EPC16string10StringViewPC28internal7strconv12fold__digitsGlE(self, init, f) {
    let _tmp = self;
    let _tmp$2 = init;
    let _tmp$3 = 0;
    while (true) {
      const str = _tmp;
      const ret = _tmp$2;
      const len = _tmp$3;
      _L: {
        if ((str.end - str.start | 0) >= 1) {
          const _x = str.str.charCodeAt(str.start);
          if (_x >= 48 && _x <= 57) {
            const _x$2 = new _M0TPC16string10StringView(str.str, str.start + 1 | 0, str.end);
            _tmp = _x$2;
            _tmp$2 = f(_x - 48 | 0, ret);
            _tmp$3 = len + 1 | 0;
            continue;
          } else {
            if (_x === 95) {
              const _x$2 = new _M0TPC16string10StringView(str.str, str.start + 1 | 0, str.end);
              _tmp = _x$2;
              continue;
            } else {
              break _L;
            }
          }
        } else {
          break _L;
        }
      }
      return { _0: str, _1: ret, _2: len };
    }
  }
  function _M0FPC28internal7strconv13parse__digits(s, x) {
    return _M0EPC16string10StringViewPC28internal7strconv12fold__digitsGlE(s, x, (digit, acc) => BigInt.asUintN(64, BigInt.asUintN(64, acc * 10n) + BigInt.asUintN(64, BigInt(digit >>> 0))));
  }
  function _M0FPC28internal7strconv20try__parse__19digits(s, x) {
    let _tmp = s;
    let _tmp$2 = x;
    let _tmp$3 = 0;
    while (true) {
      const s$2 = _tmp;
      const x$2 = _tmp$2;
      const len = _tmp$3;
      let s$3;
      _L: {
        if ((s$2.end - s$2.start | 0) >= 1) {
          const _x = s$2.str.charCodeAt(s$2.start);
          if (_x >= 48 && _x <= 57) {
            const _x$2 = new _M0TPC16string10StringView(s$2.str, s$2.start + 1 | 0, s$2.end);
            if (BigInt.asUintN(64, x$2) < BigInt.asUintN(64, _M0FPC28internal7strconv17min__19digit__int)) {
              _tmp = _x$2;
              _tmp$2 = BigInt.asUintN(64, BigInt.asUintN(64, x$2 * 10n) + BigInt.asUintN(64, BigInt((_x - 48 | 0) >>> 0)));
              _tmp$3 = len + 1 | 0;
              continue;
            } else {
              s$3 = s$2;
              break _L;
            }
          } else {
            if (_x === 95) {
              const _x$2 = new _M0TPC16string10StringView(s$2.str, s$2.start + 1 | 0, s$2.end);
              _tmp = _x$2;
              continue;
            } else {
              s$3 = s$2;
              break _L;
            }
          }
        } else {
          s$3 = s$2;
          break _L;
        }
      }
      return { _0: s$3, _1: x$2, _2: len };
    }
  }
  function _M0FPC28internal7strconv17parse__scientific(s) {
    let s$2 = s;
    let neg_exp = false;
    let rest;
    let ch;
    _L: {
      _L$2: {
        const _bind = s$2;
        if ((_bind.end - _bind.start | 0) >= 1) {
          const _x = _bind.str.charCodeAt(_bind.start);
          switch (_x) {
            case 43: {
              const _x$2 = new _M0TPC16string10StringView(_bind.str, _bind.start + 1 | 0, _bind.end);
              rest = _x$2;
              ch = _x;
              break _L$2;
            }
            case 45: {
              const _x$3 = new _M0TPC16string10StringView(_bind.str, _bind.start + 1 | 0, _bind.end);
              rest = _x$3;
              ch = _x;
              break _L$2;
            }
          }
        }
        break _L;
      }
      neg_exp = ch === 45;
      s$2 = rest;
    }
    _L$2: {
      const _bind = s$2;
      if ((_bind.end - _bind.start | 0) >= 1) {
        const _x = _bind.str.charCodeAt(_bind.start);
        if (_x >= 48 && _x <= 57) {
          const _bind$2 = _M0EPC16string10StringViewPC28internal7strconv12fold__digitsGlE(s$2, _M0FPC28internal7strconv17parse__scientificN8exp__numS2598, (digit, exp_num) => BigInt.asIntN(64, exp_num) < BigInt.asIntN(64, 65536n) ? BigInt.asUintN(64, BigInt.asUintN(64, 10n * exp_num) + BigInt.asUintN(64, BigInt(digit))) : exp_num);
          const _s = _bind$2._0;
          const _exp_num = _bind$2._1;
          return neg_exp ? { _0: _s, _1: BigInt.asUintN(64, -_exp_num) } : { _0: _s, _1: _exp_num };
        } else {
          break _L$2;
        }
      } else {
        break _L$2;
      }
    }
    return undefined;
  }
  function _M0FPC28internal7strconv13parse__number(s) {
    let s$2;
    let negative;
    _L: {
      let rest;
      _L$2: {
        if ((s.end - s.start | 0) >= 1) {
          const _x = s.str.charCodeAt(s.start);
          switch (_x) {
            case 45: {
              const _x$2 = new _M0TPC16string10StringView(s.str, s.start + 1 | 0, s.end);
              s$2 = _x$2;
              negative = true;
              break _L;
            }
            case 43: {
              const _x$3 = new _M0TPC16string10StringView(s.str, s.start + 1 | 0, s.end);
              rest = _x$3;
              break _L$2;
            }
            default: {
              rest = s;
              break _L$2;
            }
          }
        } else {
          rest = s;
          break _L$2;
        }
      }
      s$2 = rest;
      negative = false;
      break _L;
    }
    if ((s$2.end - s$2.start | 0) === 0) {
      return new _M0DTPC16result6ResultGORPC28internal7strconv6NumberRPC15error5ErrorE2Ok(undefined);
    }
    const _bind = _M0FPC28internal7strconv13parse__digits(s$2, 0n);
    const _s = _bind._0;
    const _mantissa = _bind._1;
    const _consumed = _bind._2;
    let mantissa = _mantissa;
    let s$3 = _s;
    let n_digits = _consumed;
    let n_after_dot = 0;
    let exponent = 0n;
    const _bind$2 = s$3;
    if ((_bind$2.end - _bind$2.start | 0) >= 1) {
      const _x = _bind$2.str.charCodeAt(_bind$2.start);
      if (_x === 46) {
        const _x$2 = new _M0TPC16string10StringView(_bind$2.str, _bind$2.start + 1 | 0, _bind$2.end);
        s$3 = _x$2;
        const _bind$3 = _M0FPC28internal7strconv13parse__digits(s$3, mantissa);
        const _new_s = _bind$3._0;
        const _new_mantissa = _bind$3._1;
        const _consumed_digit = _bind$3._2;
        s$3 = _new_s;
        mantissa = _new_mantissa;
        n_after_dot = _consumed_digit;
        exponent = BigInt.asUintN(64, -BigInt.asUintN(64, BigInt(n_after_dot)));
      }
    }
    n_digits = n_digits + n_after_dot | 0;
    if (n_digits === 0) {
      return new _M0DTPC16result6ResultGORPC28internal7strconv6NumberRPC15error5ErrorE2Ok(undefined);
    }
    let exp_number = 0n;
    let rest;
    _L$2: {
      _L$3: {
        const _bind$3 = s$3;
        if ((_bind$3.end - _bind$3.start | 0) >= 1) {
          const _x = _bind$3.str.charCodeAt(_bind$3.start);
          switch (_x) {
            case 101: {
              const _x$2 = new _M0TPC16string10StringView(_bind$3.str, _bind$3.start + 1 | 0, _bind$3.end);
              rest = _x$2;
              break _L$3;
            }
            case 69: {
              const _x$3 = new _M0TPC16string10StringView(_bind$3.str, _bind$3.start + 1 | 0, _bind$3.end);
              rest = _x$3;
              break _L$3;
            }
          }
        }
        break _L$2;
      }
      const _bind$3 = _M0FPC28internal7strconv17parse__scientific(rest);
      let _bind$4;
      if (_bind$3 === undefined) {
        return new _M0DTPC16result6ResultGORPC28internal7strconv6NumberRPC15error5ErrorE2Ok(undefined);
      } else {
        const _Some = _bind$3;
        _bind$4 = _Some;
      }
      const _new_s = _bind$4._0;
      const _exp_number_val = _bind$4._1;
      s$3 = _new_s;
      exp_number = _exp_number_val;
      exponent = BigInt.asUintN(64, exponent + exp_number);
    }
    const _bind$3 = s$3;
    if ((_bind$3.end - _bind$3.start | 0) === 0) {
      if (n_digits <= 19) {
        return new _M0DTPC16result6ResultGORPC28internal7strconv6NumberRPC15error5ErrorE2Ok(new _M0TPC28internal7strconv6Number(exponent, mantissa, negative, false));
      }
      n_digits = n_digits - 19 | 0;
      let many_digits = false;
      let _tmp = s.str;
      let _tmp$2 = s.start;
      let _tmp$3 = s.end;
      _L$3: while (true) {
        const s_str = _tmp;
        const s_start = _tmp$2;
        const s_end = _tmp$3;
        _L$4: {
          let rest$2;
          let ch;
          _L$5: {
            if ((s_end - s_start | 0) >= 1) {
              const _x = s_str.charCodeAt(s_start);
              switch (_x) {
                case 48: {
                  const _x$2 = new _M0TPC16string10StringView(s_str, s_start + 1 | 0, s_end);
                  rest$2 = _x$2;
                  ch = _x;
                  break _L$5;
                }
                case 46: {
                  const _x$3 = new _M0TPC16string10StringView(s_str, s_start + 1 | 0, s_end);
                  rest$2 = _x$3;
                  ch = _x;
                  break _L$5;
                }
                default: {
                  break _L$4;
                }
              }
            } else {
              break _L$4;
            }
          }
          n_digits = n_digits - ((ch - 46 | 0) / 2 | 0) | 0;
          _tmp = rest$2.str;
          _tmp$2 = rest$2.start;
          _tmp$3 = rest$2.end;
          continue;
        }
        break;
      }
      if (n_digits > 0) {
        many_digits = true;
        mantissa = 0n;
        const _bind$4 = _M0FPC28internal7strconv20try__parse__19digits(s, mantissa);
        const _s$2 = _bind$4._0;
        const _new_mantissa = _bind$4._1;
        const _consumed_digit = _bind$4._2;
        mantissa = _new_mantissa;
        let _tmp$4;
        if (BigInt.asUintN(64, mantissa) >= BigInt.asUintN(64, _M0FPC28internal7strconv17min__19digit__int)) {
          _tmp$4 = _consumed_digit;
        } else {
          if (_M0MPC16string6String24char__length__ge_2einner(_s$2.str, 1, _s$2.start, _s$2.end)) {
            const _tmp$5 = _s$2.str;
            const _bind$5 = _M0MPC16string6String29offset__of__nth__char_2einner(_s$2.str, 1, _s$2.start, _s$2.end);
            let _tmp$6;
            if (_bind$5 === undefined) {
              _tmp$6 = _s$2.end;
            } else {
              const _Some = _bind$5;
              _tmp$6 = _Some;
            }
            const _x = new _M0TPC16string10StringView(_tmp$5, _tmp$6, _s$2.end);
            const _bind$6 = _M0FPC28internal7strconv20try__parse__19digits(_x, mantissa);
            const _new_mantissa$2 = _bind$6._1;
            const _consumed_digit$2 = _bind$6._2;
            mantissa = _new_mantissa$2;
            _tmp$4 = _consumed_digit$2;
          } else {
            return new _M0DTPC16result6ResultGORPC28internal7strconv6NumberRPC15error5ErrorE2Ok(undefined);
          }
        }
        exponent = BigInt.asUintN(64, BigInt(_tmp$4));
        exponent = BigInt.asUintN(64, exponent + exp_number);
      }
      return new _M0DTPC16result6ResultGORPC28internal7strconv6NumberRPC15error5ErrorE2Ok(new _M0TPC28internal7strconv6Number(exponent, mantissa, negative, many_digits));
    } else {
      return _M0FPC28internal7strconv11syntax__errGORPC28internal7strconv6NumberE();
    }
  }
  function _M0FPC28internal7strconv15parse__inf__nan(rest) {
    let pos;
    let rest$2;
    _L: {
      let rest$3;
      _L$2: {
        if ((rest.end - rest.start | 0) >= 1) {
          const _x = rest.str.charCodeAt(rest.start);
          switch (_x) {
            case 45: {
              const _x$2 = new _M0TPC16string10StringView(rest.str, rest.start + 1 | 0, rest.end);
              pos = false;
              rest$2 = _x$2;
              break _L;
            }
            case 43: {
              const _x$3 = new _M0TPC16string10StringView(rest.str, rest.start + 1 | 0, rest.end);
              rest$3 = _x$3;
              break _L$2;
            }
            default: {
              rest$3 = rest;
              break _L$2;
            }
          }
        } else {
          rest$3 = rest;
          break _L$2;
        }
      }
      pos = true;
      rest$2 = rest$3;
      break _L;
    }
    let _cursor_297 = 0;
    const _input_end_299 = rest$2.end - rest$2.start | 0;
    let _accept_state_300 = -1;
    let _match_end_301 = -1;
    let _labelled_block_result;
    _L$2: {
      let _labelled_block_result$2;
      _L$3: {
        if ((_cursor_297 + 2 | 0) < _input_end_299) {
          let _labelled_block_result$3;
          _L$4: {
            let _labelled_block_result$4;
            _L$5: {
              const _next_char_322 = rest$2.str.charCodeAt(rest$2.start + _cursor_297 | 0);
              _cursor_297 = _cursor_297 + 1 | 0;
              if (_next_char_322 < 79) {
                if (_next_char_322 < 74) {
                  if (_next_char_322 < 73) {
                    _labelled_block_result = undefined;
                    break _L$2;
                  } else {
                    _labelled_block_result$3 = undefined;
                    break _L$4;
                  }
                } else {
                  if (_next_char_322 > 77) {
                    _labelled_block_result$4 = undefined;
                    break _L$5;
                  } else {
                    _labelled_block_result = undefined;
                    break _L$2;
                  }
                }
              } else {
                if (_next_char_322 > 104) {
                  if (_next_char_322 < 110) {
                    if (_next_char_322 < 106) {
                      _labelled_block_result$3 = undefined;
                      break _L$4;
                    } else {
                      _labelled_block_result = undefined;
                      break _L$2;
                    }
                  } else {
                    if (_next_char_322 > 110) {
                      _labelled_block_result = undefined;
                      break _L$2;
                    } else {
                      _labelled_block_result$4 = undefined;
                      break _L$5;
                    }
                  }
                } else {
                  _labelled_block_result = undefined;
                  break _L$2;
                }
              }
            }
            let _labelled_block_result$5;
            _L$6: {
              const _next_char_320 = rest$2.str.charCodeAt(rest$2.start + _cursor_297 | 0);
              _cursor_297 = _cursor_297 + 1 | 0;
              if (_next_char_320 < 66) {
                if (_next_char_320 < 65) {
                  _labelled_block_result = undefined;
                  break _L$2;
                } else {
                  _labelled_block_result$5 = undefined;
                  break _L$6;
                }
              } else {
                if (_next_char_320 > 96) {
                  if (_next_char_320 < 98) {
                    _labelled_block_result$5 = undefined;
                    break _L$6;
                  } else {
                    _labelled_block_result = undefined;
                    break _L$2;
                  }
                } else {
                  _labelled_block_result = undefined;
                  break _L$2;
                }
              }
            }
            let _labelled_block_result$6;
            _L$7: {
              const _next_char_318 = rest$2.str.charCodeAt(rest$2.start + _cursor_297 | 0);
              _cursor_297 = _cursor_297 + 1 | 0;
              if (_next_char_318 < 79) {
                if (_next_char_318 < 78) {
                  _labelled_block_result = undefined;
                  break _L$2;
                } else {
                  _labelled_block_result$6 = undefined;
                  break _L$7;
                }
              } else {
                if (_next_char_318 > 109) {
                  if (_next_char_318 < 111) {
                    _labelled_block_result$6 = undefined;
                    break _L$7;
                  } else {
                    _labelled_block_result = undefined;
                    break _L$2;
                  }
                } else {
                  _labelled_block_result = undefined;
                  break _L$2;
                }
              }
            }
            if (_cursor_297 < _input_end_299) {
              _labelled_block_result = undefined;
              break _L$2;
            } else {
              _accept_state_300 = 0;
              _match_end_301 = _cursor_297;
              _labelled_block_result = undefined;
              break _L$2;
            }
          }
          let _labelled_block_result$4;
          _L$5: {
            const _next_char_316 = rest$2.str.charCodeAt(rest$2.start + _cursor_297 | 0);
            _cursor_297 = _cursor_297 + 1 | 0;
            if (_next_char_316 < 79) {
              if (_next_char_316 < 78) {
                _labelled_block_result = undefined;
                break _L$2;
              } else {
                _labelled_block_result$4 = undefined;
                break _L$5;
              }
            } else {
              if (_next_char_316 > 109) {
                if (_next_char_316 < 111) {
                  _labelled_block_result$4 = undefined;
                  break _L$5;
                } else {
                  _labelled_block_result = undefined;
                  break _L$2;
                }
              } else {
                _labelled_block_result = undefined;
                break _L$2;
              }
            }
          }
          let _labelled_block_result$5;
          _L$6: {
            const _next_char_314 = rest$2.str.charCodeAt(rest$2.start + _cursor_297 | 0);
            _cursor_297 = _cursor_297 + 1 | 0;
            if (_next_char_314 < 71) {
              if (_next_char_314 < 70) {
                _labelled_block_result = undefined;
                break _L$2;
              } else {
                _labelled_block_result$5 = undefined;
                break _L$6;
              }
            } else {
              if (_next_char_314 > 101) {
                if (_next_char_314 < 103) {
                  _labelled_block_result$5 = undefined;
                  break _L$6;
                } else {
                  _labelled_block_result = undefined;
                  break _L$2;
                }
              } else {
                _labelled_block_result = undefined;
                break _L$2;
              }
            }
          }
          if (_cursor_297 < _input_end_299) {
            let _labelled_block_result$6;
            _L$7: {
              const _next_char_312 = rest$2.str.charCodeAt(rest$2.start + _cursor_297 | 0);
              _cursor_297 = _cursor_297 + 1 | 0;
              if (_next_char_312 < 74) {
                if (_next_char_312 < 73) {
                  _labelled_block_result = undefined;
                  break _L$2;
                } else {
                  _labelled_block_result$6 = undefined;
                  break _L$7;
                }
              } else {
                if (_next_char_312 > 104) {
                  if (_next_char_312 < 106) {
                    _labelled_block_result$6 = undefined;
                    break _L$7;
                  } else {
                    _labelled_block_result = undefined;
                    break _L$2;
                  }
                } else {
                  _labelled_block_result = undefined;
                  break _L$2;
                }
              }
            }
            if ((_cursor_297 + 3 | 0) < _input_end_299) {
              let _labelled_block_result$7;
              _L$8: {
                const _next_char_310 = rest$2.str.charCodeAt(rest$2.start + _cursor_297 | 0);
                _cursor_297 = _cursor_297 + 1 | 0;
                if (_next_char_310 < 79) {
                  if (_next_char_310 < 78) {
                    _labelled_block_result = undefined;
                    break _L$2;
                  } else {
                    _labelled_block_result$7 = undefined;
                    break _L$8;
                  }
                } else {
                  if (_next_char_310 > 109) {
                    if (_next_char_310 < 111) {
                      _labelled_block_result$7 = undefined;
                      break _L$8;
                    } else {
                      _labelled_block_result = undefined;
                      break _L$2;
                    }
                  } else {
                    _labelled_block_result = undefined;
                    break _L$2;
                  }
                }
              }
              let _labelled_block_result$8;
              _L$9: {
                const _next_char_308 = rest$2.str.charCodeAt(rest$2.start + _cursor_297 | 0);
                _cursor_297 = _cursor_297 + 1 | 0;
                if (_next_char_308 < 74) {
                  if (_next_char_308 < 73) {
                    _labelled_block_result = undefined;
                    break _L$2;
                  } else {
                    _labelled_block_result$8 = undefined;
                    break _L$9;
                  }
                } else {
                  if (_next_char_308 > 104) {
                    if (_next_char_308 < 106) {
                      _labelled_block_result$8 = undefined;
                      break _L$9;
                    } else {
                      _labelled_block_result = undefined;
                      break _L$2;
                    }
                  } else {
                    _labelled_block_result = undefined;
                    break _L$2;
                  }
                }
              }
              let _labelled_block_result$9;
              _L$10: {
                const _next_char_306 = rest$2.str.charCodeAt(rest$2.start + _cursor_297 | 0);
                _cursor_297 = _cursor_297 + 1 | 0;
                if (_next_char_306 < 85) {
                  if (_next_char_306 < 84) {
                    _labelled_block_result = undefined;
                    break _L$2;
                  } else {
                    _labelled_block_result$9 = undefined;
                    break _L$10;
                  }
                } else {
                  if (_next_char_306 > 115) {
                    if (_next_char_306 < 117) {
                      _labelled_block_result$9 = undefined;
                      break _L$10;
                    } else {
                      _labelled_block_result = undefined;
                      break _L$2;
                    }
                  } else {
                    _labelled_block_result = undefined;
                    break _L$2;
                  }
                }
              }
              let _labelled_block_result$10;
              _L$11: {
                const _next_char_304 = rest$2.str.charCodeAt(rest$2.start + _cursor_297 | 0);
                _cursor_297 = _cursor_297 + 1 | 0;
                if (_next_char_304 < 90) {
                  if (_next_char_304 < 89) {
                    _labelled_block_result = undefined;
                    break _L$2;
                  } else {
                    _labelled_block_result$10 = undefined;
                    break _L$11;
                  }
                } else {
                  if (_next_char_304 > 120) {
                    if (_next_char_304 < 122) {
                      _labelled_block_result$10 = undefined;
                      break _L$11;
                    } else {
                      _labelled_block_result = undefined;
                      break _L$2;
                    }
                  } else {
                    _labelled_block_result = undefined;
                    break _L$2;
                  }
                }
              }
              if (_cursor_297 < _input_end_299) {
                _labelled_block_result = undefined;
                break _L$2;
              } else {
                _labelled_block_result$2 = undefined;
                break _L$3;
              }
            } else {
              _labelled_block_result = undefined;
              break _L$2;
            }
          } else {
            _labelled_block_result$2 = undefined;
            break _L$3;
          }
        } else {
          _labelled_block_result = undefined;
          break _L$2;
        }
      }
      _accept_state_300 = 1;
      _match_end_301 = _cursor_297;
      _labelled_block_result = undefined;
      break _L$2;
    }
    const _bind = _accept_state_300;
    switch (_bind) {
      case 0: {
        return new _M0DTPC16result6ResultGdRPC15error5ErrorE2Ok(_M0FPC16double14not__a__number);
      }
      case 1: {
        return pos ? new _M0DTPC16result6ResultGdRPC15error5ErrorE2Ok(_M0FPC16double8infinity) : new _M0DTPC16result6ResultGdRPC15error5ErrorE2Ok(_M0FPC16double13neg__infinity);
      }
      default: {
        return _M0FPC28internal7strconv11syntax__errGdE();
      }
    }
  }
  function _M0FPC28internal7strconv12checked__mul(a, b) {
    if (BigInt.asUintN(64, a) === BigInt.asUintN(64, 0n) || BigInt.asUintN(64, b) === BigInt.asUintN(64, 0n)) {
      return _M0FPC28internal7strconv12checked__mulN6constrS2726;
    }
    if (BigInt.asUintN(64, a) === BigInt.asUintN(64, 1n)) {
      return b;
    }
    if (BigInt.asUintN(64, b) === BigInt.asUintN(64, 1n)) {
      return a;
    }
    if ($i64_clz(b) === 0 || $i64_clz(a) === 0) {
      return undefined;
    }
    if (b === 0n) {
      $panic();
    }
    const quotient = BigInt.asUintN(64, BigInt.asUintN(64, 18446744073709551615n) / BigInt.asUintN(64, b));
    if (BigInt.asUintN(64, a) > BigInt.asUintN(64, quotient)) {
      return undefined;
    }
    return BigInt.asUintN(64, a * b);
  }
  function _M0FPC28internal7strconv17check__underscore(str) {
    if (_M0MPC16string10StringView20contains__code__unit(str, 95)) {
      let rest;
      if ((str.end - str.start | 0) >= 1) {
        const _x = str.str.charCodeAt(str.start);
        switch (_x) {
          case 43: {
            const _x$2 = new _M0TPC16string10StringView(str.str, str.start + 1 | 0, str.end);
            rest = _x$2;
            break;
          }
          case 45: {
            const _x$3 = new _M0TPC16string10StringView(str.str, str.start + 1 | 0, str.end);
            rest = _x$3;
            break;
          }
          default: {
            rest = str;
          }
        }
      } else {
        rest = str;
      }
      let rest$2;
      let allow_underscore;
      let hex;
      _L: {
        let _cursor_216 = 0;
        const _input_end_218 = rest.end - rest.start | 0;
        let _accept_state_219 = -1;
        let _match_end_220 = -1;
        let _labelled_block_result;
        _L$2: {
          if ((_cursor_216 + 1 | 0) < _input_end_218) {
            if (rest.str.charCodeAt(rest.start + _cursor_216 | 0) === 48) {
              _cursor_216 = _cursor_216 + 1 | 0;
              let _labelled_block_result$2;
              _L$3: {
                let _labelled_block_result$3;
                _L$4: {
                  let _labelled_block_result$4;
                  _L$5: {
                    const _next_char_222 = rest.str.charCodeAt(rest.start + _cursor_216 | 0);
                    _cursor_216 = _cursor_216 + 1 | 0;
                    if (_next_char_222 < 89) {
                      if (_next_char_222 < 79) {
                        if (_next_char_222 === 66) {
                          _labelled_block_result$2 = undefined;
                          break _L$3;
                        } else {
                          _labelled_block_result = undefined;
                          break _L$2;
                        }
                      } else {
                        if (_next_char_222 > 79) {
                          if (_next_char_222 < 88) {
                            _labelled_block_result = undefined;
                            break _L$2;
                          } else {
                            _labelled_block_result$4 = undefined;
                            break _L$5;
                          }
                        } else {
                          _labelled_block_result$3 = undefined;
                          break _L$4;
                        }
                      }
                    } else {
                      if (_next_char_222 > 97) {
                        if (_next_char_222 < 112) {
                          if (_next_char_222 < 99) {
                            _labelled_block_result$2 = undefined;
                            break _L$3;
                          } else {
                            if (_next_char_222 > 110) {
                              _labelled_block_result$3 = undefined;
                              break _L$4;
                            } else {
                              _labelled_block_result = undefined;
                              break _L$2;
                            }
                          }
                        } else {
                          if (_next_char_222 > 119) {
                            if (_next_char_222 < 121) {
                              _labelled_block_result$4 = undefined;
                              break _L$5;
                            } else {
                              _labelled_block_result = undefined;
                              break _L$2;
                            }
                          } else {
                            _labelled_block_result = undefined;
                            break _L$2;
                          }
                        }
                      } else {
                        _labelled_block_result = undefined;
                        break _L$2;
                      }
                    }
                  }
                  _accept_state_219 = 2;
                  _match_end_220 = _cursor_216;
                  _labelled_block_result = undefined;
                  break _L$2;
                }
                _accept_state_219 = 1;
                _match_end_220 = _cursor_216;
                _labelled_block_result = undefined;
                break _L$2;
              }
              _accept_state_219 = 0;
              _match_end_220 = _cursor_216;
              _labelled_block_result = undefined;
              break _L$2;
            } else {
              _labelled_block_result = undefined;
              break _L$2;
            }
          } else {
            _labelled_block_result = undefined;
            break _L$2;
          }
        }
        const _bind = _accept_state_219;
        switch (_bind) {
          case 2: {
            const rest$3 = _M0MPC16string10StringView12unsafe__view(rest, _match_end_220, _input_end_218);
            rest$2 = rest$3;
            allow_underscore = true;
            hex = true;
            break _L;
          }
          case 1: {
            const rest$4 = _M0MPC16string10StringView12unsafe__view(rest, _match_end_220, _input_end_218);
            rest$2 = rest$4;
            allow_underscore = true;
            hex = false;
            break _L;
          }
          case 0: {
            const rest$5 = _M0MPC16string10StringView12unsafe__view(rest, _match_end_220, _input_end_218);
            rest$2 = rest$5;
            allow_underscore = true;
            hex = false;
            break _L;
          }
          default: {
            rest$2 = rest;
            allow_underscore = false;
            hex = false;
            break _L;
          }
        }
      }
      let _tmp = rest$2.str;
      let _tmp$2 = rest$2.start;
      let _tmp$3 = rest$2.end;
      let _tmp$4 = allow_underscore;
      let _tmp$5 = false;
      while (true) {
        const rest_str = _tmp;
        const rest_start = _tmp$2;
        const rest_end = _tmp$3;
        const allow_underscore$2 = _tmp$4;
        const follow_underscore = _tmp$5;
        let rest$3;
        _L$2: {
          _L$3: {
            let rest$4;
            _L$4: {
              _L$5: {
                let rest$5;
                _L$6: {
                  let rest$6;
                  _L$7: {
                    if ((rest_end - rest_start | 0) === 0) {
                      return true;
                    } else {
                      if ((rest_end - rest_start | 0) === 1) {
                        const _x = rest_str.charCodeAt(rest_start);
                        if (_x === 95) {
                          return false;
                        } else {
                          if (_x >= 48 && _x <= 57) {
                            const _x$2 = new _M0TPC16string10StringView(rest_str, rest_start + 1 | 0, rest_end);
                            rest$6 = _x$2;
                            break _L$7;
                          } else {
                            if (_x >= 97 && _x <= 102) {
                              const _x$2 = new _M0TPC16string10StringView(rest_str, rest_start + 1 | 0, rest_end);
                              if (hex) {
                                rest$5 = _x$2;
                                break _L$6;
                              } else {
                                if (_x === 101) {
                                  if (follow_underscore === true) {
                                    break _L$5;
                                  } else {
                                    rest$4 = _x$2;
                                    break _L$4;
                                  }
                                } else {
                                  if (follow_underscore === true) {
                                    break _L$3;
                                  } else {
                                    rest$3 = _x$2;
                                    break _L$2;
                                  }
                                }
                              }
                            } else {
                              if (_x >= 65 && _x <= 70) {
                                const _x$2 = new _M0TPC16string10StringView(rest_str, rest_start + 1 | 0, rest_end);
                                if (hex) {
                                  rest$5 = _x$2;
                                  break _L$6;
                                } else {
                                  if (_x === 69) {
                                    if (follow_underscore === true) {
                                      break _L$5;
                                    } else {
                                      rest$4 = _x$2;
                                      break _L$4;
                                    }
                                  } else {
                                    if (follow_underscore === true) {
                                      break _L$3;
                                    } else {
                                      rest$3 = _x$2;
                                      break _L$2;
                                    }
                                  }
                                }
                              } else {
                                if (_x === 46) {
                                  if (follow_underscore === true) {
                                    break _L$5;
                                  } else {
                                    const _x$2 = new _M0TPC16string10StringView(rest_str, rest_start + 1 | 0, rest_end);
                                    rest$4 = _x$2;
                                    break _L$4;
                                  }
                                } else {
                                  if (_x === 43) {
                                    if (follow_underscore === true) {
                                      break _L$5;
                                    } else {
                                      const _x$2 = new _M0TPC16string10StringView(rest_str, rest_start + 1 | 0, rest_end);
                                      rest$4 = _x$2;
                                      break _L$4;
                                    }
                                  } else {
                                    if (_x === 45) {
                                      if (follow_underscore === true) {
                                        break _L$5;
                                      } else {
                                        const _x$2 = new _M0TPC16string10StringView(rest_str, rest_start + 1 | 0, rest_end);
                                        rest$4 = _x$2;
                                        break _L$4;
                                      }
                                    } else {
                                      if (follow_underscore === true) {
                                        break _L$3;
                                      } else {
                                        const _bind = _M0MPC16string6String29offset__of__nth__char_2einner(rest_str, 1, rest_start, rest_end);
                                        let _tmp$6;
                                        if (_bind === undefined) {
                                          _tmp$6 = rest_end;
                                        } else {
                                          const _Some = _bind;
                                          _tmp$6 = _Some;
                                        }
                                        const _x$2 = new _M0TPC16string10StringView(rest_str, _tmp$6, rest_end);
                                        rest$3 = _x$2;
                                        break _L$2;
                                      }
                                    }
                                  }
                                }
                              }
                            }
                          }
                        }
                      } else {
                        const _x = rest_str.charCodeAt(rest_start);
                        if (_x === 95) {
                          if (allow_underscore$2 === false) {
                            return false;
                          } else {
                            const _bind = rest_start + 1 | 0;
                            _tmp$2 = _bind;
                            _tmp$4 = false;
                            _tmp$5 = true;
                            continue;
                          }
                        } else {
                          if (_x >= 48 && _x <= 57) {
                            const _x$2 = new _M0TPC16string10StringView(rest_str, rest_start + 1 | 0, rest_end);
                            rest$6 = _x$2;
                            break _L$7;
                          } else {
                            if (_x >= 97 && _x <= 102) {
                              const _x$2 = new _M0TPC16string10StringView(rest_str, rest_start + 1 | 0, rest_end);
                              if (hex) {
                                rest$5 = _x$2;
                                break _L$6;
                              } else {
                                if (_x === 101) {
                                  if (follow_underscore === true) {
                                    break _L$5;
                                  } else {
                                    rest$4 = _x$2;
                                    break _L$4;
                                  }
                                } else {
                                  if (follow_underscore === true) {
                                    break _L$3;
                                  } else {
                                    rest$3 = _x$2;
                                    break _L$2;
                                  }
                                }
                              }
                            } else {
                              if (_x >= 65 && _x <= 70) {
                                const _x$2 = new _M0TPC16string10StringView(rest_str, rest_start + 1 | 0, rest_end);
                                if (hex) {
                                  rest$5 = _x$2;
                                  break _L$6;
                                } else {
                                  if (_x === 69) {
                                    if (follow_underscore === true) {
                                      break _L$5;
                                    } else {
                                      rest$4 = _x$2;
                                      break _L$4;
                                    }
                                  } else {
                                    if (follow_underscore === true) {
                                      break _L$3;
                                    } else {
                                      rest$3 = _x$2;
                                      break _L$2;
                                    }
                                  }
                                }
                              } else {
                                if (_x === 46) {
                                  if (follow_underscore === true) {
                                    break _L$5;
                                  } else {
                                    const _x$2 = new _M0TPC16string10StringView(rest_str, rest_start + 1 | 0, rest_end);
                                    rest$4 = _x$2;
                                    break _L$4;
                                  }
                                } else {
                                  if (_x === 43) {
                                    if (follow_underscore === true) {
                                      break _L$5;
                                    } else {
                                      const _x$2 = new _M0TPC16string10StringView(rest_str, rest_start + 1 | 0, rest_end);
                                      rest$4 = _x$2;
                                      break _L$4;
                                    }
                                  } else {
                                    if (_x === 45) {
                                      if (follow_underscore === true) {
                                        break _L$5;
                                      } else {
                                        const _x$2 = new _M0TPC16string10StringView(rest_str, rest_start + 1 | 0, rest_end);
                                        rest$4 = _x$2;
                                        break _L$4;
                                      }
                                    } else {
                                      if (follow_underscore === true) {
                                        break _L$3;
                                      } else {
                                        const _bind = _M0MPC16string6String29offset__of__nth__char_2einner(rest_str, 1, rest_start, rest_end);
                                        let _tmp$6;
                                        if (_bind === undefined) {
                                          _tmp$6 = rest_end;
                                        } else {
                                          const _Some = _bind;
                                          _tmp$6 = _Some;
                                        }
                                        const _x$2 = new _M0TPC16string10StringView(rest_str, _tmp$6, rest_end);
                                        rest$3 = _x$2;
                                        break _L$2;
                                      }
                                    }
                                  }
                                }
                              }
                            }
                          }
                        }
                      }
                    }
                  }
                  _tmp = rest$6.str;
                  _tmp$2 = rest$6.start;
                  _tmp$3 = rest$6.end;
                  _tmp$4 = true;
                  _tmp$5 = false;
                  continue;
                }
                _tmp = rest$5.str;
                _tmp$2 = rest$5.start;
                _tmp$3 = rest$5.end;
                _tmp$4 = true;
                _tmp$5 = false;
                continue;
              }
              return false;
            }
            _tmp = rest$4.str;
            _tmp$2 = rest$4.start;
            _tmp$3 = rest$4.end;
            _tmp$4 = false;
            _tmp$5 = false;
            continue;
          }
          return false;
        }
        _tmp = rest$3.str;
        _tmp$2 = rest$3.start;
        _tmp$3 = rest$3.end;
        _tmp$4 = false;
        _tmp$5 = false;
        continue;
      }
    } else {
      return true;
    }
  }
  function _M0FPC28internal7strconv14eisel__umul128(a, b) {
    return new _M0TPC28internal7strconv12EiselProduct(BigInt.asUintN(64, a * b), _M0MPC16uint646UInt647mul__hi(a, b));
  }
  function _M0FPC28internal7strconv20try__eisel__lemire64(mantissa, exponent, negative) {
    if (BigInt.asUintN(64, mantissa) === BigInt.asUintN(64, 0n)) {
      return negative ? $i64_reinterpret_f64(9223372036854775808n) : 0;
    }
    if (BigInt.asIntN(64, exponent) < BigInt.asIntN(64, 18446744073709551268n) || BigInt.asIntN(64, exponent) > BigInt.asIntN(64, 347n)) {
      return _M0FPC16double14not__a__number;
    }
    const exponent$2 = Number(BigInt.asIntN(32, exponent)) | 0;
    const table_index = Math.imul(exponent$2 - -348 | 0, 2) | 0;
    const pow_hi = table_index >>> 0 < _M0FPC28internal7strconv27eisel__lemire__pow10__table.length ? _M0FPC28internal7strconv27eisel__lemire__pow10__table[table_index] : $oob();
    const _p = table_index + 1 | 0;
    const pow_lo = _p >>> 0 < _M0FPC28internal7strconv27eisel__lemire__pow10__table.length ? _M0FPC28internal7strconv27eisel__lemire__pow10__table[_p] : $oob();
    const pow_exp2 = 1 + (Math.imul(exponent$2, 108853) >> 15) | 0;
    const leading_zeros = $i64_clz(mantissa);
    const normalized = BigInt.asUintN(64, mantissa << BigInt(leading_zeros & 63));
    let result_exp2 = ((pow_exp2 + 63 | 0) + 1023 | 0) - leading_zeros | 0;
    const product = _M0FPC28internal7strconv14eisel__umul128(normalized, pow_hi);
    let product_hi = product.hi;
    let product_lo = product.lo;
    if (BigInt.asUintN(64, BigInt.asUintN(64, product_hi & 511n)) === BigInt.asUintN(64, 511n) && BigInt.asUintN(64, BigInt.asUintN(64, product_lo + normalized)) < BigInt.asUintN(64, normalized)) {
      const wider = _M0FPC28internal7strconv14eisel__umul128(normalized, pow_lo);
      let merged_hi = product_hi;
      const merged_lo = BigInt.asUintN(64, product_lo + wider.hi);
      if (BigInt.asUintN(64, merged_lo) < BigInt.asUintN(64, product_lo)) {
        merged_hi = BigInt.asUintN(64, merged_hi + 1n);
      }
      if (BigInt.asUintN(64, BigInt.asUintN(64, merged_hi & 511n)) === BigInt.asUintN(64, 511n) && (BigInt.asUintN(64, BigInt.asUintN(64, merged_lo + 1n)) === BigInt.asUintN(64, 0n) && BigInt.asUintN(64, BigInt.asUintN(64, wider.lo + normalized)) < BigInt.asUintN(64, normalized))) {
        return _M0FPC16double14not__a__number;
      }
      product_hi = merged_hi;
      product_lo = merged_lo;
    }
    const top_bit = Number(BigInt.asIntN(32, BigInt.asUintN(64, BigInt.asUintN(64, product_hi) >> BigInt(63 & 63)))) | 0;
    let result_mantissa = BigInt.asUintN(64, BigInt.asUintN(64, product_hi) >> BigInt(top_bit + 9 & 63));
    result_exp2 = result_exp2 - (1 - top_bit | 0) | 0;
    if (BigInt.asUintN(64, product_lo) === BigInt.asUintN(64, 0n) && (BigInt.asUintN(64, BigInt.asUintN(64, product_hi & 511n)) === BigInt.asUintN(64, 0n) && BigInt.asUintN(64, BigInt.asUintN(64, result_mantissa & 3n)) === BigInt.asUintN(64, 1n))) {
      return _M0FPC16double14not__a__number;
    }
    result_mantissa = BigInt.asUintN(64, result_mantissa + BigInt.asUintN(64, result_mantissa & 1n));
    result_mantissa = BigInt.asUintN(64, BigInt.asUintN(64, result_mantissa) >> BigInt(1 & 63));
    if (BigInt.asUintN(64, BigInt.asUintN(64, BigInt.asUintN(64, result_mantissa) >> BigInt(53 & 63))) > BigInt.asUintN(64, 0n)) {
      result_mantissa = BigInt.asUintN(64, BigInt.asUintN(64, result_mantissa) >> BigInt(1 & 63));
      result_exp2 = result_exp2 + 1 | 0;
    }
    if (result_exp2 <= 0 || result_exp2 >= 2047) {
      return _M0FPC16double14not__a__number;
    }
    const exponent_bits = BigInt.asUintN(64, BigInt.asUintN(64, BigInt(result_exp2 >>> 0)) << BigInt(52 & 63));
    let result_bits = BigInt.asUintN(64, exponent_bits | BigInt.asUintN(64, result_mantissa & 4503599627370495n));
    if (negative) {
      result_bits = BigInt.asUintN(64, result_bits | 9223372036854775808n);
    }
    return $i64_reinterpret_f64(result_bits);
  }
  function _M0MPC28internal7strconv7Decimal9new__priv() {
    return new _M0TPC28internal7strconv7Decimal($makebytes(800, 0), 0, 0, false, false, 0);
  }
  function _M0MPC28internal7strconv7Decimal4trim(self) {
    while (true) {
      let _tmp;
      if (self.digits_num > 0) {
        const _tmp$2 = self.digits;
        const _tmp$3 = self.digits_num - 1 | 0;
        _tmp = (_tmp$3 >>> 0 < _tmp$2.length ? _tmp$2[_tmp$3] : $oob()) === 0;
      } else {
        _tmp = false;
      }
      if (_tmp) {
        self.digits_num = self.digits_num - 1 | 0;
        continue;
      } else {
        break;
      }
    }
    if (self.digits_num === 0) {
      self.decimal_point = 0;
      return;
    } else {
      return;
    }
  }
  function _M0FPC28internal7strconv26parse__decimal__from__view(str) {
    const d = _M0MPC28internal7strconv7Decimal9new__priv();
    let has_dp = false;
    let has_digits = false;
    let rest;
    _L: {
      _L$2: {
        if ((str.end - str.start | 0) >= 1) {
          const _x = str.str.charCodeAt(str.start);
          switch (_x) {
            case 45: {
              const _x$2 = new _M0TPC16string10StringView(str.str, str.start + 1 | 0, str.end);
              d.negative = true;
              rest = _x$2;
              break;
            }
            case 43: {
              rest = new _M0TPC16string10StringView(str.str, str.start + 1 | 0, str.end);
              break;
            }
            default: {
              break _L$2;
            }
          }
        } else {
          break _L$2;
        }
        break _L;
      }
      rest = str;
    }
    let rest$2;
    let _tmp = rest;
    while (true) {
      const rest$3 = _tmp;
      let rest$4;
      _L$2: {
        _L$3: {
          if ((rest$3.end - rest$3.start | 0) >= 1) {
            const _x = rest$3.str.charCodeAt(rest$3.start);
            if (_x === 95) {
              const _x$2 = new _M0TPC16string10StringView(rest$3.str, rest$3.start + 1 | 0, rest$3.end);
              _tmp = _x$2;
              continue;
            } else {
              if (_x === 46) {
                const _x$2 = new _M0TPC16string10StringView(rest$3.str, rest$3.start + 1 | 0, rest$3.end);
                if (!has_dp) {
                  has_dp = true;
                  d.decimal_point = d.digits_num;
                  _tmp = _x$2;
                  continue;
                } else {
                  const _bind = _M0FPC28internal7strconv11syntax__errGuE();
                  if (_bind.$tag === 1) {
                    const _ok = _bind;
                    _ok._0;
                  } else {
                    return _bind;
                  }
                }
              } else {
                if (_x >= 48 && _x <= 57) {
                  const _x$2 = new _M0TPC16string10StringView(rest$3.str, rest$3.start + 1 | 0, rest$3.end);
                  has_digits = true;
                  if (_x === 48 && d.digits_num === 0) {
                    d.decimal_point = d.decimal_point - 1 | 0;
                    _tmp = _x$2;
                    continue;
                  }
                  if (d.digits_num < d.digits.length) {
                    const _tmp$2 = d.digits;
                    const _tmp$3 = d.digits_num;
                    if (_tmp$3 >>> 0 < _tmp$2.length) {
                      _tmp$2[_tmp$3] = (_x - 48 | 0) & 255;
                    } else {
                      $oob();
                    }
                    d.digits_num = d.digits_num + 1 | 0;
                  } else {
                    if (!has_dp) {
                      d.overflowed = d.overflowed + 1 | 0;
                    }
                    if (_x !== 48) {
                      d.truncated = true;
                    }
                  }
                  _tmp = _x$2;
                  continue;
                } else {
                  rest$4 = rest$3;
                  break _L$3;
                }
              }
            }
          } else {
            rest$4 = rest$3;
            break _L$3;
          }
          break _L$2;
        }
        rest$2 = rest$4;
        break;
      }
      continue;
    }
    if (has_digits) {
      if (!has_dp) {
        d.decimal_point = d.digits_num;
      }
      let rest$3;
      let rest$4;
      _L$2: {
        _L$3: {
          if ((rest$2.end - rest$2.start | 0) >= 1) {
            const _x = rest$2.str.charCodeAt(rest$2.start);
            switch (_x) {
              case 101: {
                const _x$2 = new _M0TPC16string10StringView(rest$2.str, rest$2.start + 1 | 0, rest$2.end);
                rest$4 = _x$2;
                break _L$3;
              }
              case 69: {
                const _x$3 = new _M0TPC16string10StringView(rest$2.str, rest$2.start + 1 | 0, rest$2.end);
                rest$4 = _x$3;
                break _L$3;
              }
              default: {
                rest$3 = rest$2;
              }
            }
          } else {
            rest$3 = rest$2;
          }
          break _L$2;
        }
        let exp_sign = 1;
        let rest$5;
        if ((rest$4.end - rest$4.start | 0) >= 1) {
          const _x = rest$4.str.charCodeAt(rest$4.start);
          switch (_x) {
            case 43: {
              rest$5 = new _M0TPC16string10StringView(rest$4.str, rest$4.start + 1 | 0, rest$4.end);
              break;
            }
            case 45: {
              const _x$2 = new _M0TPC16string10StringView(rest$4.str, rest$4.start + 1 | 0, rest$4.end);
              exp_sign = -1;
              rest$5 = _x$2;
              break;
            }
            default: {
              rest$5 = rest$4;
            }
          }
        } else {
          rest$5 = rest$4;
        }
        _L$4: {
          _L$5: {
            if ((rest$5.end - rest$5.start | 0) >= 1) {
              const _x = rest$5.str.charCodeAt(rest$5.start);
              if (_x >= 48 && _x <= 57) {
                const effective_dp = d.decimal_point + d.overflowed | 0;
                const exp_limit = exp_sign > 0 ? (effective_dp < 311 ? 311 - effective_dp | 0 : 0) : effective_dp > -331 ? effective_dp + 331 | 0 : 0;
                let exp = 0;
                let rest$6;
                let _tmp$2 = rest$5;
                while (true) {
                  const rest$7 = _tmp$2;
                  let rest$8;
                  _L$6: {
                    if ((rest$7.end - rest$7.start | 0) >= 1) {
                      const _x$2 = rest$7.str.charCodeAt(rest$7.start);
                      if (_x$2 === 95) {
                        const _x$3 = new _M0TPC16string10StringView(rest$7.str, rest$7.start + 1 | 0, rest$7.end);
                        _tmp$2 = _x$3;
                        continue;
                      } else {
                        if (_x$2 >= 48 && _x$2 <= 57) {
                          const _x$3 = new _M0TPC16string10StringView(rest$7.str, rest$7.start + 1 | 0, rest$7.end);
                          if (exp < exp_limit) {
                            exp = (Math.imul(exp, 10) | 0) + (_x$2 - 48 | 0) | 0;
                            if (exp > exp_limit) {
                              exp = exp_limit;
                            }
                          }
                          _tmp$2 = _x$3;
                          continue;
                        } else {
                          rest$8 = rest$7;
                          break _L$6;
                        }
                      }
                    } else {
                      rest$8 = rest$7;
                      break _L$6;
                    }
                  }
                  rest$6 = rest$8;
                  break;
                }
                d.decimal_point = d.decimal_point + (Math.imul(exp_sign, exp) | 0) | 0;
                rest$3 = rest$6;
              } else {
                break _L$5;
              }
            } else {
              break _L$5;
            }
            break _L$4;
          }
          const _bind = _M0FPC28internal7strconv11syntax__errGRPC16string10StringViewE();
          if (_bind.$tag === 1) {
            const _ok = _bind;
            rest$3 = _ok._0;
          } else {
            return _bind;
          }
        }
      }
      if ((rest$3.end - rest$3.start | 0) === 0) {
        _M0MPC28internal7strconv7Decimal4trim(d);
        return new _M0DTPC16result6ResultGRPC28internal7strconv7DecimalRPC15error5ErrorE2Ok(d);
      } else {
        return _M0FPC28internal7strconv11syntax__errGRPC16string10StringViewE();
      }
    } else {
      return _M0FPC28internal7strconv11syntax__errGRPC16string10StringViewE();
    }
  }
  function _M0FPC28internal7strconv20parse__decimal__priv(str) {
    return _M0FPC28internal7strconv26parse__decimal__from__view(str);
  }
  function _M0FPC28internal7strconv14assemble__bits(mantissa, exponent, negative) {
    const biased_exp = exponent - _M0FPC28internal7strconv12double__info.bias | 0;
    let bits = BigInt.asUintN(64, mantissa & BigInt.asUintN(64, BigInt.asUintN(64, 1n << BigInt(_M0FPC28internal7strconv12double__info.mantissa_bits & 63)) - 1n));
    const exp_bits = BigInt.asUintN(64, BigInt(biased_exp & ((1 << _M0FPC28internal7strconv12double__info.exponent_bits) - 1 | 0)));
    bits = BigInt.asUintN(64, bits | BigInt.asUintN(64, exp_bits << BigInt(_M0FPC28internal7strconv12double__info.mantissa_bits & 63)));
    if (negative) {
      bits = BigInt.asUintN(64, bits | BigInt.asUintN(64, BigInt.asUintN(64, 1n << BigInt(_M0FPC28internal7strconv12double__info.mantissa_bits & 63)) << BigInt(_M0FPC28internal7strconv12double__info.exponent_bits & 63)));
    }
    return bits;
  }
  function _M0MPC28internal7strconv7Decimal17should__round__up(self, d) {
    if (d < 0 || d >= self.digits_num) {
      return false;
    }
    let _tmp;
    const _tmp$2 = self.digits;
    if ((d >>> 0 < _tmp$2.length ? _tmp$2[d] : $oob()) === 5) {
      _tmp = (d + 1 | 0) === self.digits_num;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      if (self.truncated) {
        return true;
      }
      let _tmp$3;
      if (d > 0) {
        const _tmp$4 = self.digits;
        const _tmp$5 = d - 1 | 0;
        _tmp$3 = ((_tmp$5 >>> 0 < _tmp$4.length ? _tmp$4[_tmp$5] : $oob()) % 2 | 0) !== 0;
      } else {
        _tmp$3 = false;
      }
      return _tmp$3;
    }
    const _tmp$3 = self.digits;
    return (d >>> 0 < _tmp$3.length ? _tmp$3[d] : $oob()) >= 5;
  }
  function _M0MPC28internal7strconv7Decimal16rounded__integer(self) {
    if (self.decimal_point > 20) {
      return 18446744073709551615n;
    }
    let _tmp = 0n;
    let _tmp$2 = 0;
    while (true) {
      const n = _tmp;
      const i = _tmp$2;
      if (i < self.decimal_point && i < self.digits_num) {
        const _tmp$3 = BigInt.asUintN(64, n * 10n);
        const _tmp$4 = self.digits;
        const _p = i >>> 0 < _tmp$4.length ? _tmp$4[i] : $oob();
        _tmp = BigInt.asUintN(64, _tmp$3 + BigInt.asUintN(64, BigInt(_p)));
        _tmp$2 = i + 1 | 0;
        continue;
      } else {
        let n$2;
        let _tmp$3 = n;
        let _tmp$4 = i;
        while (true) {
          const n$3 = _tmp$3;
          const i$2 = _tmp$4;
          if (i$2 < self.decimal_point) {
            _tmp$3 = BigInt.asUintN(64, n$3 * 10n);
            _tmp$4 = i$2 + 1 | 0;
            continue;
          } else {
            n$2 = n$3;
            break;
          }
        }
        return _M0MPC28internal7strconv7Decimal17should__round__up(self, self.decimal_point) ? BigInt.asUintN(64, n$2 + 1n) : n$2;
      }
    }
  }
  function _M0MPC28internal7strconv7Decimal11new__digits(self, s) {
    const new_digits = (s >>> 0 < _M0FPC28internal7strconv19left__shift__cheats.length ? _M0FPC28internal7strconv19left__shift__cheats[s] : $oob())._0;
    const cheat_num = (s >>> 0 < _M0FPC28internal7strconv19left__shift__cheats.length ? _M0FPC28internal7strconv19left__shift__cheats[s] : $oob())._1;
    const _bind = cheat_num.length;
    let less;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < _bind) {
        const code_unit = cheat_num.charCodeAt(i);
        if (i >= self.digits_num) {
          less = true;
          break;
        }
        const d = code_unit - 48 | 0;
        const _tmp$2 = self.digits;
        if ((i >>> 0 < _tmp$2.length ? _tmp$2[i] : $oob()) !== d) {
          const _tmp$3 = self.digits;
          less = (i >>> 0 < _tmp$3.length ? _tmp$3[i] : $oob()) < d;
          break;
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        less = false;
        break;
      }
    }
    return less ? new_digits - 1 | 0 : new_digits;
  }
  function _M0MPC28internal7strconv7Decimal11left__shift(self, s) {
    const new_digits = _M0MPC28internal7strconv7Decimal11new__digits(self, s);
    let read_index = self.digits_num - 1 | 0;
    let write_index = self.digits_num + new_digits | 0;
    let acc = 0n;
    while (true) {
      if (read_index >= 0) {
        const _tmp = self.digits;
        const _tmp$2 = read_index;
        const _p = _tmp$2 >>> 0 < _tmp.length ? _tmp[_tmp$2] : $oob();
        const d = BigInt.asUintN(64, BigInt(_p));
        acc = BigInt.asUintN(64, acc + BigInt.asUintN(64, d << BigInt(s & 63)));
        const _tmp$3 = acc;
        if (10n === 0n) {
          $panic();
        }
        const quo = BigInt.asUintN(64, BigInt.asIntN(64, _tmp$3) / BigInt.asIntN(64, 10n));
        const rem = Number(BigInt.asIntN(32, BigInt.asUintN(64, acc - BigInt.asUintN(64, quo * 10n)))) | 0;
        write_index = write_index - 1 | 0;
        if (write_index < self.digits.length) {
          const _tmp$4 = self.digits;
          const _tmp$5 = write_index;
          if (_tmp$5 >>> 0 < _tmp$4.length) {
            _tmp$4[_tmp$5] = rem & 255;
          } else {
            $oob();
          }
        } else {
          if (rem !== 0) {
            self.truncated = true;
          }
        }
        acc = quo;
        read_index = read_index - 1 | 0;
        continue;
      } else {
        break;
      }
    }
    while (true) {
      if (BigInt.asIntN(64, acc) > BigInt.asIntN(64, 0n)) {
        const _tmp = acc;
        if (10n === 0n) {
          $panic();
        }
        const quo = BigInt.asUintN(64, BigInt.asIntN(64, _tmp) / BigInt.asIntN(64, 10n));
        const rem = Number(BigInt.asIntN(32, BigInt.asUintN(64, acc - BigInt.asUintN(64, 10n * quo)))) | 0;
        write_index = write_index - 1 | 0;
        if (write_index < self.digits.length) {
          const _tmp$2 = self.digits;
          const _tmp$3 = write_index;
          if (_tmp$3 >>> 0 < _tmp$2.length) {
            _tmp$2[_tmp$3] = rem & 255;
          } else {
            $oob();
          }
        } else {
          if (rem !== 0) {
            self.truncated = true;
          }
        }
        acc = quo;
        continue;
      } else {
        break;
      }
    }
    self.digits_num = self.digits_num + new_digits | 0;
    if (self.digits_num > self.digits.length) {
      self.digits_num = self.digits.length;
    }
    self.decimal_point = self.decimal_point + new_digits | 0;
    _M0MPC28internal7strconv7Decimal4trim(self);
  }
  function _M0MPC28internal7strconv7Decimal12right__shift(self, s) {
    let read_index = 0;
    let write_index = 0;
    let acc = 0n;
    while (true) {
      if (BigInt.asUintN(64, BigInt.asUintN(64, BigInt.asUintN(64, acc) >> BigInt(s & 63))) === BigInt.asUintN(64, 0n)) {
        if (read_index >= self.digits_num) {
          while (true) {
            if (BigInt.asUintN(64, BigInt.asUintN(64, BigInt.asUintN(64, acc) >> BigInt(s & 63))) === BigInt.asUintN(64, 0n)) {
              acc = BigInt.asUintN(64, acc * 10n);
              read_index = read_index + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          break;
        }
        const _tmp = self.digits;
        const _tmp$2 = read_index;
        const d = _tmp$2 >>> 0 < _tmp.length ? _tmp[_tmp$2] : $oob();
        acc = BigInt.asUintN(64, BigInt.asUintN(64, acc * 10n) + BigInt.asUintN(64, BigInt(d)));
        read_index = read_index + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    self.decimal_point = self.decimal_point - (read_index - 1 | 0) | 0;
    const mask = BigInt.asUintN(64, BigInt.asUintN(64, 1n << BigInt(s & 63)) - 1n);
    while (true) {
      if (read_index < self.digits_num) {
        const out = BigInt.asUintN(64, BigInt.asUintN(64, acc) >> BigInt(s & 63));
        const _tmp = self.digits;
        const _tmp$2 = write_index;
        if (_tmp$2 >>> 0 < _tmp.length) {
          _tmp[_tmp$2] = (Number(BigInt.asIntN(32, out)) | 0) & 255;
        } else {
          $oob();
        }
        write_index = write_index + 1 | 0;
        acc = BigInt.asUintN(64, acc & mask);
        const _tmp$3 = self.digits;
        const _tmp$4 = read_index;
        const d = _tmp$4 >>> 0 < _tmp$3.length ? _tmp$3[_tmp$4] : $oob();
        acc = BigInt.asUintN(64, BigInt.asUintN(64, acc * 10n) + BigInt.asUintN(64, BigInt(d)));
        read_index = read_index + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    while (true) {
      if (BigInt.asUintN(64, acc) > BigInt.asUintN(64, 0n)) {
        const out = BigInt.asUintN(64, BigInt.asUintN(64, acc) >> BigInt(s & 63));
        if (write_index < self.digits.length) {
          const _tmp = self.digits;
          const _tmp$2 = write_index;
          if (_tmp$2 >>> 0 < _tmp.length) {
            _tmp[_tmp$2] = (Number(BigInt.asIntN(32, out)) | 0) & 255;
          } else {
            $oob();
          }
          write_index = write_index + 1 | 0;
        } else {
          if (BigInt.asUintN(64, out) > BigInt.asUintN(64, 0n)) {
            self.truncated = true;
          }
        }
        acc = BigInt.asUintN(64, acc & mask);
        acc = BigInt.asUintN(64, acc * 10n);
        continue;
      } else {
        break;
      }
    }
    self.digits_num = write_index;
    _M0MPC28internal7strconv7Decimal4trim(self);
  }
  function _M0MPC28internal7strconv7Decimal11shift__priv(self, s) {
    if (self.digits_num === 0) {
      return undefined;
    }
    let s$2 = s;
    if (s$2 > 0) {
      while (true) {
        if (s$2 > 59) {
          _M0MPC28internal7strconv7Decimal11left__shift(self, 59);
          s$2 = s$2 - 59 | 0;
          continue;
        } else {
          break;
        }
      }
      _M0MPC28internal7strconv7Decimal11left__shift(self, s$2);
    }
    if (s$2 < 0) {
      while (true) {
        if (s$2 < -59) {
          _M0MPC28internal7strconv7Decimal12right__shift(self, 59);
          s$2 = s$2 + 59 | 0;
          continue;
        } else {
          break;
        }
      }
      _M0MPC28internal7strconv7Decimal12right__shift(self, -s$2 | 0);
      return;
    } else {
      return;
    }
  }
  function _M0MPC28internal7strconv7Decimal16to__double__priv(self) {
    let exponent = 0;
    let mantissa = 0n;
    const effective_dp = self.decimal_point + self.overflowed | 0;
    if (self.digits_num === 0 || effective_dp < -330) {
      mantissa = 0n;
      exponent = _M0FPC28internal7strconv12double__info.bias;
      const bits = _M0FPC28internal7strconv14assemble__bits(mantissa, exponent, self.negative);
      return new _M0DTPC16result6ResultGdRPC15error5ErrorE2Ok($i64_reinterpret_f64(bits));
    }
    if (self.decimal_point > 310) {
      const _bind = _M0FPC28internal7strconv10range__errGuE();
      if (_bind.$tag === 1) {
        const _ok = _bind;
        _ok._0;
      } else {
        return _bind;
      }
    }
    self.decimal_point = self.decimal_point + self.overflowed | 0;
    while (true) {
      if (self.decimal_point > 0) {
        let n;
        if (self.decimal_point >= _M0FPC28internal7strconv6powtab.length) {
          n = 60;
        } else {
          const _p = self.decimal_point;
          n = _p >>> 0 < _M0FPC28internal7strconv6powtab.length ? _M0FPC28internal7strconv6powtab[_p] : $oob();
        }
        _M0MPC28internal7strconv7Decimal11shift__priv(self, -n | 0);
        exponent = exponent + n | 0;
        continue;
      } else {
        break;
      }
    }
    while (true) {
      let _tmp;
      if (self.decimal_point < 0) {
        _tmp = true;
      } else {
        let _tmp$2;
        if (self.decimal_point === 0) {
          const _tmp$3 = self.digits;
          _tmp$2 = (0 >>> 0 < _tmp$3.length ? _tmp$3[0] : $oob()) < 5;
        } else {
          _tmp$2 = false;
        }
        _tmp = _tmp$2;
      }
      if (_tmp) {
        let n;
        if ((-self.decimal_point | 0) >= _M0FPC28internal7strconv6powtab.length) {
          n = 60;
        } else {
          const _p = -self.decimal_point | 0;
          n = _p >>> 0 < _M0FPC28internal7strconv6powtab.length ? _M0FPC28internal7strconv6powtab[_p] : $oob();
        }
        _M0MPC28internal7strconv7Decimal11shift__priv(self, n);
        exponent = exponent - n | 0;
        continue;
      } else {
        break;
      }
    }
    exponent = exponent - 1 | 0;
    if (exponent < (_M0FPC28internal7strconv12double__info.bias + 1 | 0)) {
      const n = (_M0FPC28internal7strconv12double__info.bias + 1 | 0) - exponent | 0;
      _M0MPC28internal7strconv7Decimal11shift__priv(self, -n | 0);
      exponent = exponent + n | 0;
    }
    if ((exponent - _M0FPC28internal7strconv12double__info.bias | 0) >= ((1 << _M0FPC28internal7strconv12double__info.exponent_bits) - 1 | 0)) {
      const _bind = _M0FPC28internal7strconv10range__errGuE();
      if (_bind.$tag === 1) {
        const _ok = _bind;
        _ok._0;
      } else {
        return _bind;
      }
    }
    _M0MPC28internal7strconv7Decimal11shift__priv(self, _M0FPC28internal7strconv12double__info.mantissa_bits + 1 | 0);
    mantissa = _M0MPC28internal7strconv7Decimal16rounded__integer(self);
    if (BigInt.asUintN(64, mantissa) === BigInt.asUintN(64, BigInt.asUintN(64, 2n << BigInt(_M0FPC28internal7strconv12double__info.mantissa_bits & 63)))) {
      mantissa = BigInt.asUintN(64, BigInt.asIntN(64, mantissa) >> BigInt(1 & 63));
      exponent = exponent + 1 | 0;
      if ((exponent - _M0FPC28internal7strconv12double__info.bias | 0) >= ((1 << _M0FPC28internal7strconv12double__info.exponent_bits) - 1 | 0)) {
        const _bind = _M0FPC28internal7strconv10range__errGuE();
        if (_bind.$tag === 1) {
          const _ok = _bind;
          _ok._0;
        } else {
          return _bind;
        }
      }
    }
    if (BigInt.asUintN(64, BigInt.asUintN(64, mantissa & BigInt.asUintN(64, 1n << BigInt(_M0FPC28internal7strconv12double__info.mantissa_bits & 63)))) === BigInt.asUintN(64, 0n)) {
      exponent = _M0FPC28internal7strconv12double__info.bias;
    }
    const bits = _M0FPC28internal7strconv14assemble__bits(mantissa, exponent, self.negative);
    return new _M0DTPC16result6ResultGdRPC15error5ErrorE2Ok($i64_reinterpret_f64(bits));
  }
  function _M0FPC28internal7strconv17pow10__fast__path(exponent) {
    const _p = exponent & 31;
    return _p >>> 0 < _M0FPC28internal7strconv5table.length ? _M0FPC28internal7strconv5table[_p] : $oob();
  }
  function _M0MPC28internal7strconv6Number14is__fast__path(self) {
    return BigInt.asIntN(64, _M0FPC28internal7strconv25min__exponent__fast__path) <= BigInt.asIntN(64, self.exponent) && (BigInt.asIntN(64, self.exponent) <= BigInt.asIntN(64, _M0FPC28internal7strconv36max__exponent__disguised__fast__path) && (BigInt.asUintN(64, self.mantissa) <= BigInt.asUintN(64, _M0FPC28internal7strconv25max__mantissa__fast__path) && !self.many_digits));
  }
  function _M0MPC28internal7strconv6Number15try__fast__path(self) {
    if (_M0MPC28internal7strconv6Number14is__fast__path(self)) {
      let value;
      if (BigInt.asIntN(64, self.exponent) <= BigInt.asIntN(64, _M0FPC28internal7strconv25max__exponent__fast__path)) {
        const value$2 = $f64_convert_i64_u(BigInt.asUintN(64, self.mantissa));
        value = BigInt.asIntN(64, self.exponent) < BigInt.asIntN(64, 0n) ? value$2 / _M0FPC28internal7strconv17pow10__fast__path(-(Number(BigInt.asIntN(32, self.exponent)) | 0) | 0) : value$2 * _M0FPC28internal7strconv17pow10__fast__path(Number(BigInt.asIntN(32, self.exponent)) | 0);
      } else {
        const shift = BigInt.asUintN(64, self.exponent - _M0FPC28internal7strconv25max__exponent__fast__path);
        const _tmp = self.mantissa;
        const _p = Number(BigInt.asIntN(32, shift)) | 0;
        const _bind = _M0FPC28internal7strconv12checked__mul(_tmp, _p >>> 0 < _M0FPC28internal7strconv10int__pow10.length ? _M0FPC28internal7strconv10int__pow10[_p] : $oob());
        if (_bind === undefined) {
          return _M0DTPC16option6OptionGdE4None__;
        } else {
          const _Some = _bind;
          const _mantissa = _Some;
          if (BigInt.asUintN(64, _mantissa) > BigInt.asUintN(64, _M0FPC28internal7strconv25max__mantissa__fast__path)) {
            return _M0DTPC16option6OptionGdE4None__;
          }
          value = $f64_convert_i64_u(BigInt.asUintN(64, _mantissa)) * _M0FPC28internal7strconv17pow10__fast__path(Number(BigInt.asIntN(32, _M0FPC28internal7strconv25max__exponent__fast__path)) | 0);
        }
      }
      return new _M0DTPC16option6OptionGdE4Some(self.negative ? -value : value);
    } else {
      return _M0DTPC16option6OptionGdE4None__;
    }
  }
  function _M0FPC28internal7strconv13parse__double(str) {
    if (!((str.end - str.start | 0) === 0)) {
      if (_M0FPC28internal7strconv17check__underscore(str)) {
        const _bind = _M0FPC28internal7strconv13parse__number(str);
        let _bind$2;
        if (_bind.$tag === 1) {
          const _ok = _bind;
          _bind$2 = _ok._0;
        } else {
          return _bind;
        }
        if (_bind$2 === undefined) {
          return _M0FPC28internal7strconv15parse__inf__nan(str);
        } else {
          const _Some = _bind$2;
          const _num = _Some;
          const _bind$3 = _M0MPC28internal7strconv6Number15try__fast__path(_num);
          if (_bind$3.$tag === 1) {
            const _Some$2 = _bind$3;
            const _value = _Some$2._0;
            return new _M0DTPC16result6ResultGdRPC15error5ErrorE2Ok(_value);
          } else {
            const fast = _num.many_digits ? _M0FPC16double14not__a__number : _M0FPC28internal7strconv20try__eisel__lemire64(_num.mantissa, _num.exponent, _num.negative);
            if (fast !== fast) {
              const _bind$4 = _M0FPC28internal7strconv20parse__decimal__priv(str);
              let _tmp;
              if (_bind$4.$tag === 1) {
                const _ok = _bind$4;
                _tmp = _ok._0;
              } else {
                return _bind$4;
              }
              return _M0MPC28internal7strconv7Decimal16to__double__priv(_tmp);
            } else {
              return new _M0DTPC16result6ResultGdRPC15error5ErrorE2Ok(fast);
            }
          }
        }
      } else {
        return _M0FPC28internal7strconv11syntax__errGdE();
      }
    } else {
      return _M0FPC28internal7strconv11syntax__errGdE();
    }
  }
  function _M0MPC14json4Json4JsonGdE(value) {
    return _M0IPC16double6DoublePC14json6ToJson8to__json(value);
  }
  function _M0FPC14json20offset__to__position(input, offset) {
    const _bind = _M0MPC16string10StringView11code__units(input);
    const _bind$2 = _bind.end - _bind.start | 0;
    const _bind$3 = offset < 0 ? 0 : offset > _bind$2 ? _bind$2 : offset;
    const _bind_buf = _bind.buf;
    const _bind_start = _bind.start;
    const _bind_end = _bind$3 + _bind.start | 0;
    const _bind$4 = _bind_end - _bind_start | 0;
    let _tmp = 0;
    let _tmp$2 = 1;
    let _tmp$3 = 0;
    while (true) {
      const _ = _tmp;
      const line = _tmp$2;
      const column = _tmp$3;
      if (_ < _bind$4) {
        const code_unit = _bind_buf[_bind_start + _ | 0];
        if (code_unit === 10) {
          _tmp = _ + 1 | 0;
          _tmp$2 = line + 1 | 0;
          _tmp$3 = 0;
          continue;
        } else {
          _tmp = _ + 1 | 0;
          _tmp$3 = column + 1 | 0;
          continue;
        }
      } else {
        return new _M0TPC14json8Position(line, column);
      }
    }
  }
  function _M0MPC14json12ParseContext21invalid__char_2einnerGORPC14json4JsonE(ctx, shift) {
    const offset = ctx.offset + shift | 0;
    return new _M0DTPC16result6ResultGORPC14json4JsonRPC14json10ParseErrorE3Err(new _M0DTPC15error5Error52moonbitlang_2fcore_2fjson_2eParseError_2eInvalidChar(_M0FPC14json20offset__to__position(ctx.input, offset), _M0MPC16option6Option10unwrap__orGcE(_M0MPC16string10StringView9get__char(ctx.input, offset), 65533)));
  }
  function _M0MPC14json12ParseContext21invalid__char_2einnerGcE(ctx, shift) {
    const offset = ctx.offset + shift | 0;
    return new _M0DTPC16result6ResultGcRPC14json10ParseErrorE3Err(new _M0DTPC15error5Error52moonbitlang_2fcore_2fjson_2eParseError_2eInvalidChar(_M0FPC14json20offset__to__position(ctx.input, offset), _M0MPC16option6Option10unwrap__orGcE(_M0MPC16string10StringView9get__char(ctx.input, offset), 65533)));
  }
  function _M0MPC14json12ParseContext21invalid__char_2einnerGiE(ctx, shift) {
    const offset = ctx.offset + shift | 0;
    return new _M0DTPC16result6ResultGiRPC14json10ParseErrorE3Err(new _M0DTPC15error5Error52moonbitlang_2fcore_2fjson_2eParseError_2eInvalidChar(_M0FPC14json20offset__to__position(ctx.input, offset), _M0MPC16option6Option10unwrap__orGcE(_M0MPC16string10StringView9get__char(ctx.input, offset), 65533)));
  }
  function _M0MPC14json12ParseContext21invalid__char_2einnerGsE(ctx, shift) {
    const offset = ctx.offset + shift | 0;
    return new _M0DTPC16result6ResultGsRPC14json10ParseErrorE3Err(new _M0DTPC15error5Error52moonbitlang_2fcore_2fjson_2eParseError_2eInvalidChar(_M0FPC14json20offset__to__position(ctx.input, offset), _M0MPC16option6Option10unwrap__orGcE(_M0MPC16string10StringView9get__char(ctx.input, offset), 65533)));
  }
  function _M0MPC14json12ParseContext21invalid__char_2einnerGuE(ctx, shift) {
    const offset = ctx.offset + shift | 0;
    return new _M0DTPC16result6ResultGuRPC14json10ParseErrorE3Err(new _M0DTPC15error5Error52moonbitlang_2fcore_2fjson_2eParseError_2eInvalidChar(_M0FPC14json20offset__to__position(ctx.input, offset), _M0MPC16option6Option10unwrap__orGcE(_M0MPC16string10StringView9get__char(ctx.input, offset), 65533)));
  }
  function _M0IPC16double6DoublePC14json6ToJson8to__json(self) {
    if (self !== self) {
      const _p = "NaN";
      return new _M0DTPC14json4Json6String(_p);
    } else {
      if (self > $i64_reinterpret_f64(9218868437227405311n)) {
        const _p = "Infinity";
        return new _M0DTPC14json4Json6String(_p);
      } else {
        if (self < $i64_reinterpret_f64(18442240474082181119n)) {
          const _p = "-Infinity";
          return new _M0DTPC14json4Json6String(_p);
        } else {
          const _p = undefined;
          return new _M0DTPC14json4Json6Number(self, _p);
        }
      }
    }
  }
  function _M0MPC14json12ParseContext21lex__skip__whitespace(ctx) {
    const end = ctx.end_offset;
    let _tmp;
    let _tmp$2 = ctx.offset;
    _L: while (true) {
      const offset = _tmp$2;
      if (offset >= end) {
        _tmp = offset;
        break;
      }
      _L$2: {
        const _bind = ctx.input;
        const _bind$2 = _bind.str.charCodeAt(_bind.start + offset | 0);
        switch (_bind$2) {
          case 32: {
            break _L$2;
          }
          case 9: {
            break _L$2;
          }
          case 13: {
            break _L$2;
          }
          case 10: {
            break _L$2;
          }
          default: {
            _tmp = offset;
            break _L;
          }
        }
      }
      _tmp$2 = offset + 1 | 0;
      continue;
    }
    ctx.offset = _tmp;
  }
  function _M0FPC14json12checked__mul(a, b) {
    if (BigInt.asUintN(64, a) === BigInt.asUintN(64, 0n) || BigInt.asUintN(64, b) === BigInt.asUintN(64, 0n)) {
      return _M0FPC14json12checked__mulN6constrS2999;
    }
    if (BigInt.asUintN(64, a) === BigInt.asUintN(64, 1n)) {
      return b;
    }
    if (BigInt.asUintN(64, b) === BigInt.asUintN(64, 1n)) {
      return a;
    }
    if ($i64_clz(b) === 0 || $i64_clz(a) === 0) {
      return undefined;
    }
    if (b === 0n) {
      $panic();
    }
    const quotient = BigInt.asUintN(64, BigInt.asUintN(64, 18446744073709551615n) / BigInt.asUintN(64, b));
    return BigInt.asUintN(64, a) > BigInt.asUintN(64, quotient) ? undefined : BigInt.asUintN(64, a * b);
  }
  function _M0FPC14json23json__pow10__fast__path(exponent) {
    const _p = exponent & 31;
    return _p >>> 0 < _M0FPC14json12pow10__table.length ? _M0FPC14json12pow10__table[_p] : $oob();
  }
  function _M0MPC14json14JsonNumberScan17try__fast__double(self) {
    if (BigInt.asUintN(64, self.mantissa) === BigInt.asUintN(64, 0n)) {
      return self.negative ? -0 : 0;
    }
    if (self.many_digits || (BigInt.asIntN(64, self.exponent) < BigInt.asIntN(64, 18446744073709551594n) || (BigInt.asIntN(64, self.exponent) > BigInt.asIntN(64, 37n) || BigInt.asUintN(64, self.mantissa) > BigInt.asUintN(64, 9007199254740992n)))) {
      return _M0FPC16double14not__a__number;
    }
    let value;
    if (BigInt.asIntN(64, self.exponent) <= BigInt.asIntN(64, 22n)) {
      const value$2 = $f64_convert_i64_u(BigInt.asUintN(64, self.mantissa));
      value = BigInt.asIntN(64, self.exponent) < BigInt.asIntN(64, 0n) ? value$2 / _M0FPC14json23json__pow10__fast__path(-(Number(BigInt.asIntN(32, self.exponent)) | 0) | 0) : value$2 * _M0FPC14json23json__pow10__fast__path(Number(BigInt.asIntN(32, self.exponent)) | 0);
    } else {
      const shift = BigInt.asUintN(64, self.exponent - 22n);
      const _tmp = self.mantissa;
      const _p = Number(BigInt.asIntN(32, shift)) | 0;
      const _bind = _M0FPC14json12checked__mul(_tmp, _p >>> 0 < _M0FPC14json17int__pow10__table.length ? _M0FPC14json17int__pow10__table[_p] : $oob());
      if (_bind === undefined) {
        return _M0FPC16double14not__a__number;
      } else {
        const _Some = _bind;
        const _mantissa = _Some;
        if (BigInt.asUintN(64, _mantissa) > BigInt.asUintN(64, 9007199254740992n)) {
          return _M0FPC16double14not__a__number;
        }
        value = $f64_convert_i64_u(BigInt.asUintN(64, _mantissa)) * _M0FPC14json23json__pow10__fast__path(22);
      }
    }
    return self.negative ? -value : value;
  }
  function _M0MPC14json12ParseContext17lex__integer__end(ctx, start, end) {
    const _bind = ctx.input;
    const negative = _bind.str.charCodeAt(_bind.start + start | 0) === 45;
    const number_start = negative ? start + 1 | 0 : start;
    let _tmp = number_start;
    let _tmp$2 = 0n;
    while (true) {
      const i = _tmp;
      const acc = _tmp$2;
      if (i >= end) {
        const value = negative ? BigInt.asUintN(64, -acc) : acc;
        const _bind$2 = $f64_convert_i64(BigInt.asIntN(64, value));
        const _bind$3 = undefined;
        return new _M0TPC14json11LexedNumber(_bind$3, _bind$2);
      }
      const _bind$2 = ctx.input;
      const digit = BigInt.asUintN(64, BigInt(_bind$2.str.charCodeAt(_bind$2.start + i | 0) - 48 | 0));
      const _tmp$3 = BigInt.asUintN(64, 9007199254740991n - digit);
      if (10n === 0n) {
        $panic();
      }
      if (BigInt.asIntN(64, acc) > BigInt.asIntN(64, BigInt.asUintN(64, BigInt.asIntN(64, _tmp$3) / BigInt.asIntN(64, 10n)))) {
        const s = _M0MPC16string10StringView12unsafe__view(ctx.input, start, end);
        let _try_err;
        _L: {
          const _bind$3 = _M0FPC28internal7strconv13parse__double(s);
          let value;
          if (_bind$3.$tag === 1) {
            const _ok = _bind$3;
            value = _ok._0;
          } else {
            const _err = _bind$3;
            _try_err = _err._0;
            break _L;
          }
          const _bind$4 = s;
          return new _M0TPC14json11LexedNumber(_bind$4, value);
        }
        let _tmp$4;
        if (negative) {
          const _bind$3 = s;
          _tmp$4 = new _M0TPC14json11LexedNumber(_bind$3, _M0FPC16double13neg__infinity);
        } else {
          const _bind$3 = s;
          _tmp$4 = new _M0TPC14json11LexedNumber(_bind$3, _M0FPC16double8infinity);
        }
        return _tmp$4;
      }
      _tmp = i + 1 | 0;
      _tmp$2 = BigInt.asUintN(64, BigInt.asUintN(64, acc * 10n) + digit);
      continue;
    }
  }
  function _M0MPC14json12ParseContext18scan__json__number(ctx, start, end) {
    const _bind = ctx.input;
    const negative = _bind.str.charCodeAt(_bind.start + start | 0) === 45;
    let has_decimal = false;
    let has_exponent = false;
    let exponent_negative = false;
    let exponent_part = 0n;
    let fractional_digits = 0;
    let mantissa = 0n;
    let significant_digits = 0;
    let seen_nonzero = false;
    const _bind$2 = negative ? start + 1 | 0 : start;
    let _tmp = _bind$2;
    while (true) {
      const i = _tmp;
      if (i < end) {
        _L: {
          _L$2: {
            const _bind$3 = ctx.input;
            const _bind$4 = _bind$3.str.charCodeAt(_bind$3.start + i | 0);
            if (_bind$4 >= 48 && _bind$4 <= 57) {
              const digit = _bind$4 - 48 | 0;
              if (has_exponent) {
                if (BigInt.asIntN(64, exponent_part) < BigInt.asIntN(64, 100000n)) {
                  const next_exponent = BigInt.asUintN(64, BigInt.asUintN(64, exponent_part * 10n) + BigInt.asUintN(64, BigInt(digit)));
                  exponent_part = BigInt.asIntN(64, next_exponent) > BigInt.asIntN(64, 100000n) ? 100000n : next_exponent;
                }
              } else {
                if (has_decimal) {
                  fractional_digits = fractional_digits + 1 | 0;
                }
                if (digit !== 0 || seen_nonzero) {
                  seen_nonzero = true;
                  significant_digits = significant_digits + 1 | 0;
                  if (significant_digits <= 19) {
                    mantissa = BigInt.asUintN(64, BigInt.asUintN(64, mantissa * 10n) + BigInt.asUintN(64, BigInt(digit >>> 0)));
                  }
                }
              }
            } else {
              if (_bind$4 === 46) {
                has_decimal = true;
              } else {
                if (_bind$4 === 101) {
                  break _L$2;
                } else {
                  if (_bind$4 === 69) {
                    break _L$2;
                  }
                }
              }
            }
            break _L;
          }
          has_exponent = true;
          if ((i + 1 | 0) < end) {
            const _bind$3 = ctx.input;
            const next = _bind$3.str.charCodeAt(_bind$3.start + (i + 1 | 0) | 0);
            if (next === 45) {
              exponent_negative = true;
            }
          }
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    const exponent_part$2 = exponent_negative ? BigInt.asUintN(64, -exponent_part) : exponent_part;
    return new _M0TPC14json14JsonNumberScan(negative, !has_decimal && !has_exponent, mantissa, BigInt.asUintN(64, exponent_part$2 - BigInt.asUintN(64, BigInt(fractional_digits))), significant_digits > 19);
  }
  function _M0MPC14json12ParseContext18lex__number__value(ctx, start, end) {
    const scan = _M0MPC14json12ParseContext18scan__json__number(ctx, start, end);
    if (scan.is_integer) {
      if (!scan.many_digits && (BigInt.asUintN(64, scan.exponent) === BigInt.asUintN(64, 0n) && BigInt.asUintN(64, scan.mantissa) <= BigInt.asUintN(64, 9007199254740991n))) {
        const v = $f64_convert_i64(BigInt.asIntN(64, scan.mantissa));
        const value = scan.negative ? -v : v;
        const _bind = undefined;
        return new _M0TPC14json11LexedNumber(_bind, value);
      }
      return _M0MPC14json12ParseContext17lex__integer__end(ctx, start, end);
    }
    const fast = _M0MPC14json14JsonNumberScan17try__fast__double(scan);
    if (!(fast !== fast)) {
      const _bind = undefined;
      return new _M0TPC14json11LexedNumber(_bind, fast);
    }
    if (!scan.many_digits) {
      const fast$2 = _M0FPC28internal7strconv20try__eisel__lemire64(scan.mantissa, scan.exponent, scan.negative);
      if (!(fast$2 !== fast$2)) {
        const _bind = undefined;
        return new _M0TPC14json11LexedNumber(_bind, fast$2);
      }
    }
    const s = _M0MPC16string10StringView12unsafe__view(ctx.input, start, end);
    let _try_err;
    _L: {
      const _bind = _M0FPC28internal7strconv13parse__double(s);
      let d;
      if (_bind.$tag === 1) {
        const _ok = _bind;
        d = _ok._0;
      } else {
        const _err = _bind;
        _try_err = _err._0;
        break _L;
      }
      const _bind$2 = undefined;
      return new _M0TPC14json11LexedNumber(_bind$2, d);
    }
    if (scan.negative) {
      const _bind = s;
      return new _M0TPC14json11LexedNumber(_bind, _M0FPC16double13neg__infinity);
    } else {
      const _bind = s;
      return new _M0TPC14json11LexedNumber(_bind, _M0FPC16double8infinity);
    }
  }
  function _M0MPC14json12ParseContext16lex__number__end(ctx, start, end) {
    const number = _M0MPC14json12ParseContext18lex__number__value(ctx, start, end);
    if (ctx.preserve_number_repr) {
      const _bind = number.value;
      const _bind$2 = _M0MPC16string10StringView12unsafe__view(ctx.input, start, end);
      return new _M0TPC14json11LexedNumber(_bind$2, _bind);
    } else {
      return number;
    }
  }
  function _M0MPC14json12ParseContext20reject__char_2einnerGcE(ctx, blame) {
    if (ctx.offset < ctx.end_offset) {
      const _tmp = ctx.offset;
      const _bind = _M0MPC16string10StringView9get__char(ctx.input, ctx.offset);
      let _tmp$2;
      if (_bind === -1) {
        _tmp$2 = 1;
      } else {
        const _Some = _bind;
        const _c = _Some;
        const _p = _c;
        _tmp$2 = _p <= 65535 ? 1 : 2;
      }
      ctx.offset = _tmp + _tmp$2 | 0;
      return _M0MPC14json12ParseContext21invalid__char_2einnerGcE(ctx, blame - ctx.offset | 0);
    } else {
      return new _M0DTPC16result6ResultGcRPC14json10ParseErrorE3Err(_M0DTPC15error5Error51moonbitlang_2fcore_2fjson_2eParseError_2eInvalidEof__);
    }
  }
  function _M0MPC14json12ParseContext20reject__char_2einnerGiE(ctx, blame) {
    if (ctx.offset < ctx.end_offset) {
      const _tmp = ctx.offset;
      const _bind = _M0MPC16string10StringView9get__char(ctx.input, ctx.offset);
      let _tmp$2;
      if (_bind === -1) {
        _tmp$2 = 1;
      } else {
        const _Some = _bind;
        const _c = _Some;
        const _p = _c;
        _tmp$2 = _p <= 65535 ? 1 : 2;
      }
      ctx.offset = _tmp + _tmp$2 | 0;
      return _M0MPC14json12ParseContext21invalid__char_2einnerGiE(ctx, blame - ctx.offset | 0);
    } else {
      return new _M0DTPC16result6ResultGiRPC14json10ParseErrorE3Err(_M0DTPC15error5Error51moonbitlang_2fcore_2fjson_2eParseError_2eInvalidEof__);
    }
  }
  function _M0MPC14json12ParseContext20reject__char_2einnerGuE(ctx, blame) {
    if (ctx.offset < ctx.end_offset) {
      const _tmp = ctx.offset;
      const _bind = _M0MPC16string10StringView9get__char(ctx.input, ctx.offset);
      let _tmp$2;
      if (_bind === -1) {
        _tmp$2 = 1;
      } else {
        const _Some = _bind;
        const _c = _Some;
        const _p = _c;
        _tmp$2 = _p <= 65535 ? 1 : 2;
      }
      ctx.offset = _tmp + _tmp$2 | 0;
      return _M0MPC14json12ParseContext21invalid__char_2einnerGuE(ctx, blame - ctx.offset | 0);
    } else {
      return new _M0DTPC16result6ResultGuRPC14json10ParseErrorE3Err(_M0DTPC15error5Error51moonbitlang_2fcore_2fjson_2eParseError_2eInvalidEof__);
    }
  }
  function _M0MPC14json12ParseContext12reject__charGcE(ctx, blame$46$opt) {
    let blame;
    if (blame$46$opt === undefined) {
      blame = ctx.offset;
    } else {
      const _Some = blame$46$opt;
      blame = _Some;
    }
    return _M0MPC14json12ParseContext20reject__char_2einnerGcE(ctx, blame);
  }
  function _M0MPC14json12ParseContext12reject__charGiE(ctx, blame$46$opt) {
    let blame;
    if (blame$46$opt === undefined) {
      blame = ctx.offset;
    } else {
      const _Some = blame$46$opt;
      blame = _Some;
    }
    return _M0MPC14json12ParseContext20reject__char_2einnerGiE(ctx, blame);
  }
  function _M0MPC14json12ParseContext16lex__hex__digits(ctx, n) {
    let _tmp;
    let _tmp$2 = 0;
    let _tmp$3 = 0;
    while (true) {
      const _ = _tmp$2;
      const r = _tmp$3;
      if (_ < n) {
        if (ctx.offset < ctx.end_offset) {
          const _bind = ctx.input;
          const unit = _bind.str.charCodeAt(_bind.start + ctx.offset | 0);
          let d;
          if (unit >= 48 && unit <= 57) {
            d = unit - 48 | 0;
          } else {
            if (unit >= 65 && unit <= 70) {
              d = (unit - 65 | 0) + 10 | 0;
            } else {
              if (unit >= 97 && unit <= 102) {
                d = (unit - 97 | 0) + 10 | 0;
              } else {
                const _bind$2 = _M0MPC14json12ParseContext12reject__charGiE(ctx, undefined);
                if (_bind$2.$tag === 1) {
                  const _ok = _bind$2;
                  d = _ok._0;
                } else {
                  return _bind$2;
                }
              }
            }
          }
          ctx.offset = ctx.offset + 1 | 0;
          _tmp$2 = _ + 1 | 0;
          _tmp$3 = r << 4 | d;
          continue;
        } else {
          return new _M0DTPC16result6ResultGiRPC14json10ParseErrorE3Err(_M0DTPC15error5Error51moonbitlang_2fcore_2fjson_2eParseError_2eInvalidEof__);
        }
      } else {
        _tmp = r;
        break;
      }
    }
    return new _M0DTPC16result6ResultGiRPC14json10ParseErrorE2Ok(_tmp);
  }
  function _M0MPC14json12ParseContext19unpaired__surrogateGcE(ctx, escape_start) {
    return _M0MPC14json12ParseContext21invalid__char_2einnerGcE(ctx, escape_start - ctx.offset | 0);
  }
  function _M0MPC14json12ParseContext20lex__unicode__escape(ctx) {
    const escape_start = ctx.offset - 2 | 0;
    const _bind = _M0MPC14json12ParseContext16lex__hex__digits(ctx, 4);
    let first;
    if (_bind.$tag === 1) {
      const _ok = _bind;
      first = _ok._0;
    } else {
      return _bind;
    }
    if (first >= 55296 && first <= 56319) {
      _L: {
        const _bind$2 = _M0MPC16string10StringView3get(ctx.input, ctx.offset);
        if (_bind$2 === -1) {
          break _L;
        } else {
          const _Some = _bind$2;
          const _x = _Some;
          if (_x === 92) {
            const _scanner_data_447 = ctx.input;
            const _scanner_data_start_448 = _scanner_data_447.start;
            const _scan_cursor_453 = ctx.offset;
            if (_scan_cursor_453 >>> 0 > (_scanner_data_447.end - _scanner_data_447.start | 0) >>> 0) {
              $panic("lexscan: cursor is out of range");
            }
            let _cursor_444 = _scanner_data_start_448 + _scan_cursor_453 | 0;
            const _input_end_446 = _scanner_data_start_448 + (_scanner_data_447.end - _scanner_data_447.start | 0) | 0;
            const _start_445 = _cursor_444;
            let _accept_state_449 = -1;
            let _match_end_450 = -1;
            let _labelled_block_result;
            _L$2: {
              if (_cursor_444 < _input_end_446) {
                const _next_char_452 = _scanner_data_447.str.charCodeAt(_cursor_444);
                _cursor_444 = _cursor_444 + 1 | 0;
                if (_next_char_452 < 93) {
                  if (_next_char_452 < 92) {
                    _labelled_block_result = undefined;
                    break _L$2;
                  } else {
                    if (_cursor_444 < _input_end_446) {
                      if (_scanner_data_447.str.charCodeAt(_cursor_444) === 117) {
                        _cursor_444 = _cursor_444 + 1 | 0;
                        _accept_state_449 = 1;
                        _match_end_450 = _cursor_444;
                        _labelled_block_result = undefined;
                        break _L$2;
                      } else {
                        _labelled_block_result = undefined;
                        break _L$2;
                      }
                    } else {
                      _labelled_block_result = undefined;
                      break _L$2;
                    }
                  }
                } else {
                  if (_next_char_452 > 56319) {
                    if (_next_char_452 < 57344) {
                      _accept_state_449 = 0;
                      _match_end_450 = _cursor_444;
                      _labelled_block_result = undefined;
                      break _L$2;
                    } else {
                      _labelled_block_result = undefined;
                      break _L$2;
                    }
                  } else {
                    _labelled_block_result = undefined;
                    break _L$2;
                  }
                }
              } else {
                _labelled_block_result = undefined;
                break _L$2;
              }
            }
            const _bind$3 = _accept_state_449;
            switch (_bind$3) {
              case 1: {
                const _p = _match_end_450 - _scanner_data_start_448 | 0;
                ctx.offset = _p;
                break;
              }
              case 0: {
                $panic("lexscan: cursor is inside a surrogate pair");
                break;
              }
              default: {
                const _p$2 = _start_445 - _scanner_data_start_448 | 0;
                ctx.offset = _p$2;
                ctx.offset = ctx.offset + 1 | 0;
                const _bind$4 = _M0MPC14json12ParseContext20reject__char_2einnerGuE(ctx, escape_start);
                if (_bind$4.$tag === 1) {
                  const _ok = _bind$4;
                  _ok._0;
                } else {
                  return _bind$4;
                }
              }
            }
            const _bind$5 = _M0MPC14json12ParseContext16lex__hex__digits(ctx, 4);
            let second;
            if (_bind$5.$tag === 1) {
              const _ok = _bind$5;
              second = _ok._0;
            } else {
              return _bind$5;
            }
            return second >= 56320 && second <= 57343 ? new _M0DTPC16result6ResultGcRPC14json10ParseErrorE2Ok(((first << 10) + second | 0) - 56613888 | 0) : _M0MPC14json12ParseContext19unpaired__surrogateGcE(ctx, escape_start);
          } else {
            break _L;
          }
        }
      }
      return _M0MPC14json12ParseContext20reject__char_2einnerGcE(ctx, escape_start);
    } else {
      return first >= 56320 && first <= 57343 ? _M0MPC14json12ParseContext19unpaired__surrogateGcE(ctx, escape_start) : new _M0DTPC16result6ResultGcRPC14json10ParseErrorE2Ok(first);
    }
  }
  function _M0MPC14json12ParseContext11lex__escape(ctx) {
    const i = ctx.offset;
    if (i < ctx.end_offset) {
      const _bind = ctx.input;
      const escape = _bind.str.charCodeAt(_bind.start + i | 0);
      ctx.offset = i + 1 | 0;
      _L: {
        switch (escape) {
          case 98: {
            return new _M0DTPC16result6ResultGcRPC14json10ParseErrorE2Ok(8);
          }
          case 102: {
            return new _M0DTPC16result6ResultGcRPC14json10ParseErrorE2Ok(12);
          }
          case 110: {
            return new _M0DTPC16result6ResultGcRPC14json10ParseErrorE2Ok(10);
          }
          case 114: {
            return new _M0DTPC16result6ResultGcRPC14json10ParseErrorE2Ok(13);
          }
          case 116: {
            return new _M0DTPC16result6ResultGcRPC14json10ParseErrorE2Ok(9);
          }
          case 34: {
            break _L;
          }
          case 92: {
            break _L;
          }
          case 47: {
            break _L;
          }
          case 117: {
            return _M0MPC14json12ParseContext20lex__unicode__escape(ctx);
          }
          default: {
            ctx.offset = i;
            return _M0MPC14json12ParseContext12reject__charGcE(ctx, undefined);
          }
        }
      }
      return new _M0DTPC16result6ResultGcRPC14json10ParseErrorE2Ok(escape);
    } else {
      return new _M0DTPC16result6ResultGcRPC14json10ParseErrorE3Err(_M0DTPC15error5Error51moonbitlang_2fcore_2fjson_2eParseError_2eInvalidEof__);
    }
  }
  function _M0MPC14json12ParseContext17lex__string__slow(ctx, run_start) {
    const end = ctx.end_offset;
    const _p = end - run_start | 0;
    const buf = _M0MPB13StringBuilder21StringBuilder_2einner(_p < 32 ? _p : 32);
    const _p$2 = ctx.input;
    const base = _p$2.start;
    const _p$3 = ctx.input;
    const input = _p$3.str;
    let _tmp = ctx.offset;
    let _tmp$2 = run_start;
    let _tmp$3 = 0;
    while (true) {
      const i = _tmp;
      const start = _tmp$2;
      if (i < end) {
        const unit = input.charCodeAt(base + i | 0);
        if (unit <= 92) {
          if (unit < 32) {
            ctx.offset = i + 1 | 0;
            const _bind = _M0MPC14json12ParseContext21invalid__char_2einnerGuE(ctx, -1);
            if (_bind.$tag === 1) {
              const _ok = _bind;
              _ok._0;
            } else {
              return _bind;
            }
          }
          if (unit === 34 || unit === 92) {
            if (start < i) {
              _M0IPB13StringBuilderPB6Logger11write__view(buf, new _M0TPC16string10StringView(input, base + start | 0, base + i | 0));
            }
            if (unit === 34) {
              ctx.offset = i + 1 | 0;
              break;
            }
            ctx.offset = i + 1 | 0;
            const _bind = _M0MPC14json12ParseContext11lex__escape(ctx);
            let _tmp$4;
            if (_bind.$tag === 1) {
              const _ok = _bind;
              _tmp$4 = _ok._0;
            } else {
              return _bind;
            }
            _M0IPB13StringBuilderPB6Logger11write__char(buf, _tmp$4);
            _tmp = ctx.offset;
            _tmp$2 = ctx.offset;
            _tmp$3 = ctx.offset + 32 | 0;
            continue;
          }
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        return new _M0DTPC16result6ResultGsRPC14json10ParseErrorE3Err(_M0DTPC15error5Error51moonbitlang_2fcore_2fjson_2eParseError_2eInvalidEof__);
      }
    }
    return new _M0DTPC16result6ResultGsRPC14json10ParseErrorE2Ok(buf.val);
  }
  function _M0MPC14json12ParseContext11lex__string(ctx) {
    const string_start = ctx.offset;
    const end = ctx.end_offset;
    let _tmp = string_start;
    while (true) {
      const i = _tmp;
      if (i < end) {
        const _bind = ctx.input;
        const c = _bind.str.charCodeAt(_bind.start + i | 0);
        if (c === 34) {
          ctx.offset = i + 1 | 0;
          const _p = ctx.input;
          const base = _p.start;
          const _p$2 = ctx.input;
          return new _M0DTPC16result6ResultGsRPC14json10ParseErrorE2Ok(_p$2.str.substring(base + string_start | 0, base + i | 0));
        } else {
          if (c === 92) {
            ctx.offset = i;
            const _bind$2 = _M0MPC14json12ParseContext17lex__string__slow(ctx, string_start);
            let _tmp$2;
            if (_bind$2.$tag === 1) {
              const _ok = _bind$2;
              _tmp$2 = _ok._0;
            } else {
              return _bind$2;
            }
            return new _M0DTPC16result6ResultGsRPC14json10ParseErrorE2Ok(_tmp$2);
          } else {
            if (c < 32) {
              ctx.offset = i + 1 | 0;
              const _bind$2 = _M0MPC14json12ParseContext21invalid__char_2einnerGuE(ctx, -1);
              if (_bind$2.$tag === 1) {
                const _ok = _bind$2;
                _ok._0;
              } else {
                return _bind$2;
              }
            }
          }
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return new _M0DTPC16result6ResultGsRPC14json10ParseErrorE3Err(_M0DTPC15error5Error51moonbitlang_2fcore_2fjson_2eParseError_2eInvalidEof__);
  }
  function _M0MPC14json12ParseContext16unexpected__charGORPC14json4JsonE(ctx) {
    if (ctx.offset < ctx.end_offset) {
      return _M0MPC14json12ParseContext21invalid__char_2einnerGORPC14json4JsonE(ctx, 0);
    } else {
      return new _M0DTPC16result6ResultGORPC14json4JsonRPC14json10ParseErrorE3Err(_M0DTPC15error5Error51moonbitlang_2fcore_2fjson_2eParseError_2eInvalidEof__);
    }
  }
  function _M0MPC14json12ParseContext16unexpected__charGsE(ctx) {
    if (ctx.offset < ctx.end_offset) {
      return _M0MPC14json12ParseContext21invalid__char_2einnerGsE(ctx, 0);
    } else {
      return new _M0DTPC16result6ResultGsRPC14json10ParseErrorE3Err(_M0DTPC15error5Error51moonbitlang_2fcore_2fjson_2eParseError_2eInvalidEof__);
    }
  }
  function _M0MPC14json12ParseContext16unexpected__charGuE(ctx) {
    if (ctx.offset < ctx.end_offset) {
      return _M0MPC14json12ParseContext21invalid__char_2einnerGuE(ctx, 0);
    } else {
      return new _M0DTPC16result6ResultGuRPC14json10ParseErrorE3Err(_M0DTPC15error5Error51moonbitlang_2fcore_2fjson_2eParseError_2eInvalidEof__);
    }
  }
  function _M0MPC14json12ParseContext17unexpected__tokenGORPC14json4JsonE(ctx) {
    _M0MPC14json12ParseContext21lex__skip__whitespace(ctx);
    return _M0MPC14json12ParseContext16unexpected__charGORPC14json4JsonE(ctx);
  }
  function _M0MPC14json12ParseContext17unexpected__tokenGsE(ctx) {
    _M0MPC14json12ParseContext21lex__skip__whitespace(ctx);
    return _M0MPC14json12ParseContext16unexpected__charGsE(ctx);
  }
  function _M0MPC14json12ParseContext17unexpected__tokenGuE(ctx) {
    _M0MPC14json12ParseContext21lex__skip__whitespace(ctx);
    return _M0MPC14json12ParseContext16unexpected__charGuE(ctx);
  }
  function _M0MPC14json12ParseContext10lex__value(ctx) {
    const _scanner_data_266 = ctx.input;
    const _scanner_data_start_267 = _scanner_data_266.start;
    const _scan_cursor_301 = ctx.offset;
    if (_scan_cursor_301 >>> 0 > (_scanner_data_266.end - _scanner_data_266.start | 0) >>> 0) {
      $panic("lexscan: cursor is out of range");
    }
    let _cursor_263 = _scanner_data_start_267 + _scan_cursor_301 | 0;
    const _input_end_265 = _scanner_data_start_267 + (_scanner_data_266.end - _scanner_data_266.start | 0) | 0;
    const _start_264 = _cursor_263;
    let _accept_state_268 = -1;
    let _match_end_269 = -1;
    let _match_tag_saver_0_270 = -1;
    let _tag_0_283 = -1;
    let _labelled_block_result;
    _L: {
      let _labelled_block_result$2;
      _L$2: {
        let _labelled_block_result$3;
        _L$3: {
          let _labelled_block_result$4;
          _L$4: {
            let _labelled_block_result$5;
            _L$5: {
              let _labelled_block_result$6;
              _L$6: {
                let _labelled_block_result$7;
                _L$7: {
                  let _labelled_block_result$8;
                  _L$8: {
                    let _labelled_block_result$9;
                    _L$9: {
                      let _labelled_block_result$10;
                      _L$10: {
                        let _labelled_block_result$11;
                        _L$11: {
                          let _labelled_block_result$12;
                          _L$12: {
                            _tag_0_283 = _cursor_263;
                            if (_cursor_263 < _input_end_265) {
                              let _labelled_block_result$13;
                              _L$13: {
                                const _next_char_287 = _scanner_data_266.str.charCodeAt(_cursor_263);
                                _cursor_263 = _cursor_263 + 1 | 0;
                                if (_next_char_287 < 58) {
                                  if (_next_char_287 < 33) {
                                    if (_next_char_287 < 13) {
                                      if (_next_char_287 >= 9 && _next_char_287 <= 10) {
                                        _labelled_block_result$13 = undefined;
                                        break _L$13;
                                      } else {
                                        _labelled_block_result = undefined;
                                        break _L;
                                      }
                                    } else {
                                      if (_next_char_287 > 13) {
                                        if (_next_char_287 < 32) {
                                          _labelled_block_result = undefined;
                                          break _L;
                                        } else {
                                          _labelled_block_result$13 = undefined;
                                          break _L$13;
                                        }
                                      } else {
                                        _labelled_block_result$13 = undefined;
                                        break _L$13;
                                      }
                                    }
                                  } else {
                                    if (_next_char_287 > 33) {
                                      if (_next_char_287 < 46) {
                                        if (_next_char_287 < 35) {
                                          _labelled_block_result$10 = undefined;
                                          break _L$10;
                                        } else {
                                          if (_next_char_287 > 44) {
                                            _labelled_block_result$12 = undefined;
                                            break _L$12;
                                          } else {
                                            _labelled_block_result = undefined;
                                            break _L;
                                          }
                                        }
                                      } else {
                                        if (_next_char_287 > 47) {
                                          if (_next_char_287 < 49) {
                                            _labelled_block_result$9 = undefined;
                                            break _L$9;
                                          } else {
                                            _labelled_block_result$11 = undefined;
                                            break _L$11;
                                          }
                                        } else {
                                          _labelled_block_result = undefined;
                                          break _L;
                                        }
                                      }
                                    } else {
                                      _labelled_block_result = undefined;
                                      break _L;
                                    }
                                  }
                                } else {
                                  if (_next_char_287 > 90) {
                                    if (_next_char_287 < 116) {
                                      if (_next_char_287 < 103) {
                                        if (_next_char_287 < 92) {
                                          _labelled_block_result$3 = undefined;
                                          break _L$3;
                                        } else {
                                          if (_next_char_287 > 101) {
                                            _labelled_block_result$2 = undefined;
                                            break _L$2;
                                          } else {
                                            _labelled_block_result = undefined;
                                            break _L;
                                          }
                                        }
                                      } else {
                                        if (_next_char_287 > 109) {
                                          if (_next_char_287 < 111) {
                                            _labelled_block_result$4 = undefined;
                                            break _L$4;
                                          } else {
                                            _labelled_block_result = undefined;
                                            break _L;
                                          }
                                        } else {
                                          _labelled_block_result = undefined;
                                          break _L;
                                        }
                                      }
                                    } else {
                                      if (_next_char_287 > 116) {
                                        if (_next_char_287 < 124) {
                                          if (_next_char_287 < 123) {
                                            _labelled_block_result = undefined;
                                            break _L;
                                          } else {
                                            _labelled_block_result$3 = undefined;
                                            break _L$3;
                                          }
                                        } else {
                                          if (_next_char_287 > 56319) {
                                            if (_next_char_287 < 57344) {
                                              _accept_state_268 = 0;
                                              _match_end_269 = _cursor_263;
                                              _labelled_block_result = undefined;
                                              break _L;
                                            } else {
                                              _labelled_block_result = undefined;
                                              break _L;
                                            }
                                          } else {
                                            _labelled_block_result = undefined;
                                            break _L;
                                          }
                                        }
                                      } else {
                                        _labelled_block_result$7 = undefined;
                                        break _L$7;
                                      }
                                    }
                                  } else {
                                    _labelled_block_result = undefined;
                                    break _L;
                                  }
                                }
                              }
                              while (true) {
                                _tag_0_283 = _cursor_263;
                                if (_cursor_263 < _input_end_265) {
                                  let _labelled_block_result$14;
                                  _L$14: {
                                    const _next_char_285 = _scanner_data_266.str.charCodeAt(_cursor_263);
                                    _cursor_263 = _cursor_263 + 1 | 0;
                                    if (_next_char_285 < 49) {
                                      if (_next_char_285 < 33) {
                                        if (_next_char_285 < 13) {
                                          if (_next_char_285 >= 9 && _next_char_285 <= 10) {
                                            _labelled_block_result$14 = undefined;
                                            break _L$14;
                                          } else {
                                            _labelled_block_result = undefined;
                                            break _L;
                                          }
                                        } else {
                                          if (_next_char_285 > 13) {
                                            if (_next_char_285 < 32) {
                                              _labelled_block_result = undefined;
                                              break _L;
                                            } else {
                                              _labelled_block_result$14 = undefined;
                                              break _L$14;
                                            }
                                          } else {
                                            _labelled_block_result$14 = undefined;
                                            break _L$14;
                                          }
                                        }
                                      } else {
                                        if (_next_char_285 > 33) {
                                          if (_next_char_285 < 45) {
                                            if (_next_char_285 < 35) {
                                              _labelled_block_result$10 = undefined;
                                              break _L$10;
                                            } else {
                                              _labelled_block_result = undefined;
                                              break _L;
                                            }
                                          } else {
                                            if (_next_char_285 > 45) {
                                              if (_next_char_285 < 48) {
                                                _labelled_block_result = undefined;
                                                break _L;
                                              } else {
                                                _labelled_block_result$9 = undefined;
                                                break _L$9;
                                              }
                                            } else {
                                              _labelled_block_result$12 = undefined;
                                              break _L$12;
                                            }
                                          }
                                        } else {
                                          _labelled_block_result = undefined;
                                          break _L;
                                        }
                                      }
                                    } else {
                                      if (_next_char_285 > 57) {
                                        if (_next_char_285 < 110) {
                                          if (_next_char_285 < 92) {
                                            if (_next_char_285 < 91) {
                                              _labelled_block_result = undefined;
                                              break _L;
                                            } else {
                                              _labelled_block_result$3 = undefined;
                                              break _L$3;
                                            }
                                          } else {
                                            if (_next_char_285 > 101) {
                                              if (_next_char_285 < 103) {
                                                _labelled_block_result$2 = undefined;
                                                break _L$2;
                                              } else {
                                                _labelled_block_result = undefined;
                                                break _L;
                                              }
                                            } else {
                                              _labelled_block_result = undefined;
                                              break _L;
                                            }
                                          }
                                        } else {
                                          if (_next_char_285 > 110) {
                                            if (_next_char_285 < 117) {
                                              if (_next_char_285 < 116) {
                                                _labelled_block_result = undefined;
                                                break _L;
                                              } else {
                                                _labelled_block_result$7 = undefined;
                                                break _L$7;
                                              }
                                            } else {
                                              if (_next_char_285 > 122) {
                                                if (_next_char_285 < 124) {
                                                  _labelled_block_result$3 = undefined;
                                                  break _L$3;
                                                } else {
                                                  _labelled_block_result = undefined;
                                                  break _L;
                                                }
                                              } else {
                                                _labelled_block_result = undefined;
                                                break _L;
                                              }
                                            }
                                          } else {
                                            _labelled_block_result$4 = undefined;
                                            break _L$4;
                                          }
                                        }
                                      } else {
                                        _labelled_block_result$11 = undefined;
                                        break _L$11;
                                      }
                                    }
                                  }
                                  continue;
                                } else {
                                  _labelled_block_result = undefined;
                                  break _L;
                                }
                              }
                            } else {
                              _labelled_block_result = undefined;
                              break _L;
                            }
                          }
                          _accept_state_268 = 1;
                          _match_end_269 = _cursor_263;
                          if (_cursor_263 < _input_end_265) {
                            const _next_char_289 = _scanner_data_266.str.charCodeAt(_cursor_263);
                            _cursor_263 = _cursor_263 + 1 | 0;
                            if (_next_char_289 < 49) {
                              if (_next_char_289 < 48) {
                                _labelled_block_result = undefined;
                                break _L;
                              } else {
                                _labelled_block_result$9 = undefined;
                                break _L$9;
                              }
                            } else {
                              if (_next_char_289 > 57) {
                                _labelled_block_result = undefined;
                                break _L;
                              } else {
                                _labelled_block_result$11 = undefined;
                                break _L$11;
                              }
                            }
                          } else {
                            _labelled_block_result = undefined;
                            break _L;
                          }
                        }
                        while (true) {
                          _match_tag_saver_0_270 = _tag_0_283;
                          _accept_state_268 = 2;
                          _match_end_269 = _cursor_263;
                          if (_cursor_263 < _input_end_265) {
                            const _next_char_291 = _scanner_data_266.str.charCodeAt(_cursor_263);
                            _cursor_263 = _cursor_263 + 1 | 0;
                            if (_next_char_291 < 58) {
                              if (_next_char_291 < 47) {
                                if (_next_char_291 < 46) {
                                  _labelled_block_result = undefined;
                                  break _L;
                                } else {
                                  _labelled_block_result$8 = undefined;
                                  break _L$8;
                                }
                              } else {
                                if (_next_char_291 > 47) {
                                  continue;
                                } else {
                                  _labelled_block_result = undefined;
                                  break _L;
                                }
                              }
                            } else {
                              if (_next_char_291 > 68) {
                                if (_next_char_291 < 101) {
                                  if (_next_char_291 < 70) {
                                    _labelled_block_result$6 = undefined;
                                    break _L$6;
                                  } else {
                                    _labelled_block_result = undefined;
                                    break _L;
                                  }
                                } else {
                                  if (_next_char_291 > 101) {
                                    _labelled_block_result = undefined;
                                    break _L;
                                  } else {
                                    _labelled_block_result$6 = undefined;
                                    break _L$6;
                                  }
                                }
                              } else {
                                _labelled_block_result = undefined;
                                break _L;
                              }
                            }
                          } else {
                            _labelled_block_result = undefined;
                            break _L;
                          }
                        }
                      }
                      _accept_state_268 = 3;
                      _match_end_269 = _cursor_263;
                      _labelled_block_result = undefined;
                      break _L;
                    }
                    _match_tag_saver_0_270 = _tag_0_283;
                    _accept_state_268 = 2;
                    _match_end_269 = _cursor_263;
                    if (_cursor_263 < _input_end_265) {
                      const _next_char_292 = _scanner_data_266.str.charCodeAt(_cursor_263);
                      _cursor_263 = _cursor_263 + 1 | 0;
                      if (_next_char_292 < 69) {
                        if (_next_char_292 === 46) {
                          _labelled_block_result$8 = undefined;
                          break _L$8;
                        } else {
                          _labelled_block_result = undefined;
                          break _L;
                        }
                      } else {
                        if (_next_char_292 > 69) {
                          if (_next_char_292 === 101) {
                            _labelled_block_result$6 = undefined;
                            break _L$6;
                          } else {
                            _labelled_block_result = undefined;
                            break _L;
                          }
                        } else {
                          _labelled_block_result$6 = undefined;
                          break _L$6;
                        }
                      }
                    } else {
                      _labelled_block_result = undefined;
                      break _L;
                    }
                  }
                  _accept_state_268 = 4;
                  _match_end_269 = _cursor_263;
                  if (_cursor_263 < _input_end_265) {
                    const _next_char_295 = _scanner_data_266.str.charCodeAt(_cursor_263);
                    _cursor_263 = _cursor_263 + 1 | 0;
                    if (_next_char_295 >= 48 && _next_char_295 <= 57) {
                      while (true) {
                        _match_tag_saver_0_270 = _tag_0_283;
                        _accept_state_268 = 2;
                        _match_end_269 = _cursor_263;
                        if (_cursor_263 < _input_end_265) {
                          const _next_char_294 = _scanner_data_266.str.charCodeAt(_cursor_263);
                          _cursor_263 = _cursor_263 + 1 | 0;
                          if (_next_char_294 < 69) {
                            if (_next_char_294 >= 48 && _next_char_294 <= 57) {
                              continue;
                            } else {
                              _labelled_block_result = undefined;
                              break _L;
                            }
                          } else {
                            if (_next_char_294 > 69) {
                              if (_next_char_294 === 101) {
                                _labelled_block_result$6 = undefined;
                                break _L$6;
                              } else {
                                _labelled_block_result = undefined;
                                break _L;
                              }
                            } else {
                              _labelled_block_result$6 = undefined;
                              break _L$6;
                            }
                          }
                        } else {
                          _labelled_block_result = undefined;
                          break _L;
                        }
                      }
                    } else {
                      _labelled_block_result = undefined;
                      break _L;
                    }
                  } else {
                    _labelled_block_result = undefined;
                    break _L;
                  }
                }
                _accept_state_268 = 5;
                _match_end_269 = _cursor_263;
                if (_cursor_263 < _input_end_265) {
                  if (_scanner_data_266.str.charCodeAt(_cursor_263) === 114) {
                    _cursor_263 = _cursor_263 + 1 | 0;
                    _accept_state_268 = 5;
                    _match_end_269 = _cursor_263;
                    if (_cursor_263 < _input_end_265) {
                      if (_scanner_data_266.str.charCodeAt(_cursor_263) === 117) {
                        _cursor_263 = _cursor_263 + 1 | 0;
                        _accept_state_268 = 5;
                        _match_end_269 = _cursor_263;
                        if (_cursor_263 < _input_end_265) {
                          if (_scanner_data_266.str.charCodeAt(_cursor_263) === 101) {
                            _cursor_263 = _cursor_263 + 1 | 0;
                            _accept_state_268 = 6;
                            _match_end_269 = _cursor_263;
                            _labelled_block_result = undefined;
                            break _L;
                          } else {
                            _labelled_block_result = undefined;
                            break _L;
                          }
                        } else {
                          _labelled_block_result = undefined;
                          break _L;
                        }
                      } else {
                        _labelled_block_result = undefined;
                        break _L;
                      }
                    } else {
                      _labelled_block_result = undefined;
                      break _L;
                    }
                  } else {
                    _labelled_block_result = undefined;
                    break _L;
                  }
                } else {
                  _labelled_block_result = undefined;
                  break _L;
                }
              }
              _accept_state_268 = 7;
              _match_end_269 = _cursor_263;
              if (_cursor_263 < _input_end_265) {
                let _labelled_block_result$7;
                _L$7: {
                  const _next_char_297 = _scanner_data_266.str.charCodeAt(_cursor_263);
                  _cursor_263 = _cursor_263 + 1 | 0;
                  if (_next_char_297 < 45) {
                    if (_next_char_297 === 43) {
                      _labelled_block_result$7 = undefined;
                      break _L$7;
                    } else {
                      _labelled_block_result = undefined;
                      break _L;
                    }
                  } else {
                    if (_next_char_297 > 45) {
                      if (_next_char_297 >= 48 && _next_char_297 <= 57) {
                        _labelled_block_result$5 = undefined;
                        break _L$5;
                      } else {
                        _labelled_block_result = undefined;
                        break _L;
                      }
                    } else {
                      _labelled_block_result$7 = undefined;
                      break _L$7;
                    }
                  }
                }
                _accept_state_268 = 7;
                _match_end_269 = _cursor_263;
                if (_cursor_263 < _input_end_265) {
                  const _next_char_296 = _scanner_data_266.str.charCodeAt(_cursor_263);
                  _cursor_263 = _cursor_263 + 1 | 0;
                  if (_next_char_296 >= 48 && _next_char_296 <= 57) {
                    _labelled_block_result$5 = undefined;
                    break _L$5;
                  } else {
                    _labelled_block_result = undefined;
                    break _L;
                  }
                } else {
                  _labelled_block_result = undefined;
                  break _L;
                }
              } else {
                _labelled_block_result = undefined;
                break _L;
              }
            }
            while (true) {
              _match_tag_saver_0_270 = _tag_0_283;
              _accept_state_268 = 2;
              _match_end_269 = _cursor_263;
              if (_cursor_263 < _input_end_265) {
                const _next_char_300 = _scanner_data_266.str.charCodeAt(_cursor_263);
                _cursor_263 = _cursor_263 + 1 | 0;
                if (_next_char_300 >= 48 && _next_char_300 <= 57) {
                  continue;
                } else {
                  _labelled_block_result = undefined;
                  break _L;
                }
              } else {
                _labelled_block_result = undefined;
                break _L;
              }
            }
          }
          _accept_state_268 = 5;
          _match_end_269 = _cursor_263;
          if (_cursor_263 < _input_end_265) {
            if (_scanner_data_266.str.charCodeAt(_cursor_263) === 117) {
              _cursor_263 = _cursor_263 + 1 | 0;
              _accept_state_268 = 5;
              _match_end_269 = _cursor_263;
              if (_cursor_263 < _input_end_265) {
                if (_scanner_data_266.str.charCodeAt(_cursor_263) === 108) {
                  _cursor_263 = _cursor_263 + 1 | 0;
                  _accept_state_268 = 5;
                  _match_end_269 = _cursor_263;
                  if (_cursor_263 < _input_end_265) {
                    if (_scanner_data_266.str.charCodeAt(_cursor_263) === 108) {
                      _cursor_263 = _cursor_263 + 1 | 0;
                      _accept_state_268 = 8;
                      _match_end_269 = _cursor_263;
                      _labelled_block_result = undefined;
                      break _L;
                    } else {
                      _labelled_block_result = undefined;
                      break _L;
                    }
                  } else {
                    _labelled_block_result = undefined;
                    break _L;
                  }
                } else {
                  _labelled_block_result = undefined;
                  break _L;
                }
              } else {
                _labelled_block_result = undefined;
                break _L;
              }
            } else {
              _labelled_block_result = undefined;
              break _L;
            }
          } else {
            _labelled_block_result = undefined;
            break _L;
          }
        }
        _accept_state_268 = 9;
        _match_end_269 = _cursor_263;
        _labelled_block_result = undefined;
        break _L;
      }
      _accept_state_268 = 5;
      _match_end_269 = _cursor_263;
      if (_cursor_263 < _input_end_265) {
        if (_scanner_data_266.str.charCodeAt(_cursor_263) === 97) {
          _cursor_263 = _cursor_263 + 1 | 0;
          _accept_state_268 = 5;
          _match_end_269 = _cursor_263;
          if (_cursor_263 < _input_end_265) {
            if (_scanner_data_266.str.charCodeAt(_cursor_263) === 108) {
              _cursor_263 = _cursor_263 + 1 | 0;
              _accept_state_268 = 5;
              _match_end_269 = _cursor_263;
              if (_cursor_263 < _input_end_265) {
                if (_scanner_data_266.str.charCodeAt(_cursor_263) === 115) {
                  _cursor_263 = _cursor_263 + 1 | 0;
                  _accept_state_268 = 5;
                  _match_end_269 = _cursor_263;
                  if (_cursor_263 < _input_end_265) {
                    if (_scanner_data_266.str.charCodeAt(_cursor_263) === 101) {
                      _cursor_263 = _cursor_263 + 1 | 0;
                      _accept_state_268 = 10;
                      _match_end_269 = _cursor_263;
                      _labelled_block_result = undefined;
                      break _L;
                    } else {
                      _labelled_block_result = undefined;
                      break _L;
                    }
                  } else {
                    _labelled_block_result = undefined;
                    break _L;
                  }
                } else {
                  _labelled_block_result = undefined;
                  break _L;
                }
              } else {
                _labelled_block_result = undefined;
                break _L;
              }
            } else {
              _labelled_block_result = undefined;
              break _L;
            }
          } else {
            _labelled_block_result = undefined;
            break _L;
          }
        } else {
          _labelled_block_result = undefined;
          break _L;
        }
      } else {
        _labelled_block_result = undefined;
        break _L;
      }
    }
    const _bind = _accept_state_268;
    switch (_bind) {
      case 9: {
        const _p = _match_end_269 - _scanner_data_start_267 | 0;
        ctx.offset = _p;
        return new _M0DTPC16result6ResultGORPC14json4JsonRPC14json10ParseErrorE2Ok(undefined);
      }
      case 3: {
        const _p$2 = _match_end_269 - _scanner_data_start_267 | 0;
        ctx.offset = _p$2;
        const _bind$2 = _M0MPC14json12ParseContext11lex__string(ctx);
        let _p$3;
        if (_bind$2.$tag === 1) {
          const _ok = _bind$2;
          _p$3 = _ok._0;
        } else {
          return _bind$2;
        }
        return new _M0DTPC16result6ResultGORPC14json4JsonRPC14json10ParseErrorE2Ok(new _M0DTPC14json4Json6String(_p$3));
      }
      case 2: {
        const num_start = _match_tag_saver_0_270;
        const num_end = _match_end_269;
        const _p$4 = _match_end_269 - _scanner_data_start_267 | 0;
        ctx.offset = _p$4;
        const num_end$2 = ctx.offset;
        const _bind$3 = _M0MPC14json12ParseContext16lex__number__end(ctx, num_end$2 - (num_end - num_start | 0) | 0, num_end$2);
        const _n = _bind$3.value;
        const _repr = _bind$3.repr;
        const repr = _M0MPC16option6Option3mapGRPC16string10StringViewsE(_repr, (repr$2) => _M0MPC16string10StringView9to__owned(repr$2));
        return new _M0DTPC16result6ResultGORPC14json4JsonRPC14json10ParseErrorE2Ok(new _M0DTPC14json4Json6Number(_n, repr));
      }
      case 8: {
        const _p$5 = _match_end_269 - _scanner_data_start_267 | 0;
        ctx.offset = _p$5;
        return new _M0DTPC16result6ResultGORPC14json4JsonRPC14json10ParseErrorE2Ok(_M0FPC14json4null);
      }
      case 6: {
        const _p$6 = _match_end_269 - _scanner_data_start_267 | 0;
        ctx.offset = _p$6;
        return new _M0DTPC16result6ResultGORPC14json4JsonRPC14json10ParseErrorE2Ok(_M0DTPC14json4Json4True__);
      }
      case 10: {
        const _p$7 = _match_end_269 - _scanner_data_start_267 | 0;
        ctx.offset = _p$7;
        return new _M0DTPC16result6ResultGORPC14json4JsonRPC14json10ParseErrorE2Ok(_M0DTPC14json4Json5False__);
      }
      case 1: {
        const _p$8 = _match_end_269 - _scanner_data_start_267 | 0;
        ctx.offset = _p$8;
        return _M0MPC14json12ParseContext16unexpected__charGORPC14json4JsonE(ctx);
      }
      case 4: {
        const _p$9 = _match_end_269 - _scanner_data_start_267 | 0;
        ctx.offset = _p$9;
        return _M0MPC14json12ParseContext16unexpected__charGORPC14json4JsonE(ctx);
      }
      case 7: {
        const _p$10 = _match_end_269 - _scanner_data_start_267 | 0;
        ctx.offset = _p$10;
        return _M0MPC14json12ParseContext16unexpected__charGORPC14json4JsonE(ctx);
      }
      case 5: {
        const _p$11 = _match_end_269 - _scanner_data_start_267 | 0;
        ctx.offset = _p$11;
        return _M0MPC14json12ParseContext16unexpected__charGORPC14json4JsonE(ctx);
      }
      case 0: {
        return new _M0DTPC16result6ResultGORPC14json4JsonRPC14json10ParseErrorE2Ok($panic("lexscan: cursor is inside a surrogate pair"));
      }
      default: {
        const _p$12 = _start_264 - _scanner_data_start_267 | 0;
        ctx.offset = _p$12;
        return _M0MPC14json12ParseContext17unexpected__tokenGORPC14json4JsonE(ctx);
      }
    }
  }
  function _M0MPC14json12ParseContext12make_2einner(input, reject_duplicate_keys, preserve_number_repr) {
    return new _M0TPC14json12ParseContext(0, input, input.end - input.start | 0, reject_duplicate_keys, preserve_number_repr);
  }
  function _M0MPC14json12ParseContext26lex__empty__container__end(ctx, close) {
    _M0MPC14json12ParseContext21lex__skip__whitespace(ctx);
    let _tmp;
    if (ctx.offset < ctx.end_offset) {
      const _bind = ctx.input;
      _tmp = _bind.str.charCodeAt(_bind.start + ctx.offset | 0) === close;
    } else {
      _tmp = false;
    }
    if (_tmp) {
      ctx.offset = ctx.offset + 1 | 0;
      return true;
    } else {
      return false;
    }
  }
  function _M0MPC14json12ParseContext19lex__property__name(ctx, map) {
    const _scanner_data_626 = ctx.input;
    const _scanner_data_start_627 = _scanner_data_626.start;
    const _scan_cursor_637 = ctx.offset;
    if (_scan_cursor_637 >>> 0 > (_scanner_data_626.end - _scanner_data_626.start | 0) >>> 0) {
      $panic("lexscan: cursor is out of range");
    }
    let _cursor_623 = _scanner_data_start_627 + _scan_cursor_637 | 0;
    const _input_end_625 = _scanner_data_start_627 + (_scanner_data_626.end - _scanner_data_626.start | 0) | 0;
    const _start_624 = _cursor_623;
    let _accept_state_628 = -1;
    let _match_end_629 = -1;
    let _labelled_block_result;
    _L: {
      let _labelled_block_result$2;
      _L$2: {
        if (_cursor_623 < _input_end_625) {
          let _labelled_block_result$3;
          _L$3: {
            const _next_char_635 = _scanner_data_626.str.charCodeAt(_cursor_623);
            _cursor_623 = _cursor_623 + 1 | 0;
            if (_next_char_635 < 32) {
              if (_next_char_635 < 11) {
                if (_next_char_635 < 9) {
                  _labelled_block_result = undefined;
                  break _L;
                } else {
                  _labelled_block_result$3 = undefined;
                  break _L$3;
                }
              } else {
                if (_next_char_635 > 12) {
                  if (_next_char_635 < 14) {
                    _labelled_block_result$3 = undefined;
                    break _L$3;
                  } else {
                    _labelled_block_result = undefined;
                    break _L;
                  }
                } else {
                  _labelled_block_result = undefined;
                  break _L;
                }
              }
            } else {
              if (_next_char_635 > 32) {
                if (_next_char_635 < 35) {
                  if (_next_char_635 < 34) {
                    _labelled_block_result = undefined;
                    break _L;
                  } else {
                    _labelled_block_result$2 = undefined;
                    break _L$2;
                  }
                } else {
                  if (_next_char_635 > 56319) {
                    if (_next_char_635 < 57344) {
                      _accept_state_628 = 0;
                      _match_end_629 = _cursor_623;
                      _labelled_block_result = undefined;
                      break _L;
                    } else {
                      _labelled_block_result = undefined;
                      break _L;
                    }
                  } else {
                    _labelled_block_result = undefined;
                    break _L;
                  }
                }
              } else {
                _labelled_block_result$3 = undefined;
                break _L$3;
              }
            }
          }
          while (true) {
            if (_cursor_623 < _input_end_625) {
              let _labelled_block_result$4;
              _L$4: {
                const _next_char_633 = _scanner_data_626.str.charCodeAt(_cursor_623);
                _cursor_623 = _cursor_623 + 1 | 0;
                if (_next_char_633 < 14) {
                  if (_next_char_633 < 11) {
                    if (_next_char_633 < 9) {
                      _labelled_block_result = undefined;
                      break _L;
                    } else {
                      _labelled_block_result$4 = undefined;
                      break _L$4;
                    }
                  } else {
                    if (_next_char_633 > 12) {
                      _labelled_block_result$4 = undefined;
                      break _L$4;
                    } else {
                      _labelled_block_result = undefined;
                      break _L;
                    }
                  }
                } else {
                  if (_next_char_633 > 31) {
                    if (_next_char_633 < 34) {
                      if (_next_char_633 < 33) {
                        _labelled_block_result$4 = undefined;
                        break _L$4;
                      } else {
                        _labelled_block_result = undefined;
                        break _L;
                      }
                    } else {
                      if (_next_char_633 > 34) {
                        _labelled_block_result = undefined;
                        break _L;
                      } else {
                        _labelled_block_result$2 = undefined;
                        break _L$2;
                      }
                    }
                  } else {
                    _labelled_block_result = undefined;
                    break _L;
                  }
                }
              }
              continue;
            } else {
              _labelled_block_result = undefined;
              break _L;
            }
          }
        } else {
          _labelled_block_result = undefined;
          break _L;
        }
      }
      _accept_state_628 = 1;
      _match_end_629 = _cursor_623;
      _labelled_block_result = undefined;
      break _L;
    }
    const _bind = _accept_state_628;
    switch (_bind) {
      case 1: {
        const _p = _match_end_629 - _scanner_data_start_627 | 0;
        ctx.offset = _p;
        break;
      }
      case 0: {
        $panic("lexscan: cursor is inside a surrogate pair");
        break;
      }
      default: {
        const _p$2 = _start_624 - _scanner_data_start_627 | 0;
        ctx.offset = _p$2;
        const _bind$2 = _M0MPC14json12ParseContext17unexpected__tokenGuE(ctx);
        if (_bind$2.$tag === 1) {
          const _ok = _bind$2;
          _ok._0;
        } else {
          return _bind$2;
        }
      }
    }
    const offset = ctx.offset - 1 | 0;
    const _bind$3 = _M0MPC14json12ParseContext11lex__string(ctx);
    let name;
    if (_bind$3.$tag === 1) {
      const _ok = _bind$3;
      name = _ok._0;
    } else {
      return _bind$3;
    }
    if (ctx.reject_duplicate_keys && _M0MPB3Map8containsGsRPC14json4JsonE(map, name)) {
      return new _M0DTPC16result6ResultGsRPC14json10ParseErrorE3Err(new _M0DTPC15error5Error53moonbitlang_2fcore_2fjson_2eParseError_2eDuplicateKey(_M0FPC14json20offset__to__position(ctx.input, offset), name));
    }
    const _scanner_data_660 = ctx.input;
    const _scanner_data_start_661 = _scanner_data_660.start;
    const _scan_cursor_671 = ctx.offset;
    if (_scan_cursor_671 >>> 0 > (_scanner_data_660.end - _scanner_data_660.start | 0) >>> 0) {
      $panic("lexscan: cursor is out of range");
    }
    let _cursor_657 = _scanner_data_start_661 + _scan_cursor_671 | 0;
    const _input_end_659 = _scanner_data_start_661 + (_scanner_data_660.end - _scanner_data_660.start | 0) | 0;
    const _start_658 = _cursor_657;
    let _accept_state_662 = -1;
    let _match_end_663 = -1;
    let _labelled_block_result$2;
    _L$2: {
      let _labelled_block_result$3;
      _L$3: {
        if (_cursor_657 < _input_end_659) {
          let _labelled_block_result$4;
          _L$4: {
            const _next_char_669 = _scanner_data_660.str.charCodeAt(_cursor_657);
            _cursor_657 = _cursor_657 + 1 | 0;
            if (_next_char_669 < 32) {
              if (_next_char_669 < 11) {
                if (_next_char_669 < 9) {
                  _labelled_block_result$2 = undefined;
                  break _L$2;
                } else {
                  _labelled_block_result$4 = undefined;
                  break _L$4;
                }
              } else {
                if (_next_char_669 > 12) {
                  if (_next_char_669 < 14) {
                    _labelled_block_result$4 = undefined;
                    break _L$4;
                  } else {
                    _labelled_block_result$2 = undefined;
                    break _L$2;
                  }
                } else {
                  _labelled_block_result$2 = undefined;
                  break _L$2;
                }
              }
            } else {
              if (_next_char_669 > 32) {
                if (_next_char_669 < 59) {
                  if (_next_char_669 < 58) {
                    _labelled_block_result$2 = undefined;
                    break _L$2;
                  } else {
                    _labelled_block_result$3 = undefined;
                    break _L$3;
                  }
                } else {
                  if (_next_char_669 > 56319) {
                    if (_next_char_669 < 57344) {
                      _accept_state_662 = 0;
                      _match_end_663 = _cursor_657;
                      _labelled_block_result$2 = undefined;
                      break _L$2;
                    } else {
                      _labelled_block_result$2 = undefined;
                      break _L$2;
                    }
                  } else {
                    _labelled_block_result$2 = undefined;
                    break _L$2;
                  }
                }
              } else {
                _labelled_block_result$4 = undefined;
                break _L$4;
              }
            }
          }
          while (true) {
            if (_cursor_657 < _input_end_659) {
              let _labelled_block_result$5;
              _L$5: {
                const _next_char_667 = _scanner_data_660.str.charCodeAt(_cursor_657);
                _cursor_657 = _cursor_657 + 1 | 0;
                if (_next_char_667 < 14) {
                  if (_next_char_667 < 11) {
                    if (_next_char_667 < 9) {
                      _labelled_block_result$2 = undefined;
                      break _L$2;
                    } else {
                      _labelled_block_result$5 = undefined;
                      break _L$5;
                    }
                  } else {
                    if (_next_char_667 > 12) {
                      _labelled_block_result$5 = undefined;
                      break _L$5;
                    } else {
                      _labelled_block_result$2 = undefined;
                      break _L$2;
                    }
                  }
                } else {
                  if (_next_char_667 > 31) {
                    if (_next_char_667 < 58) {
                      if (_next_char_667 < 33) {
                        _labelled_block_result$5 = undefined;
                        break _L$5;
                      } else {
                        _labelled_block_result$2 = undefined;
                        break _L$2;
                      }
                    } else {
                      if (_next_char_667 > 58) {
                        _labelled_block_result$2 = undefined;
                        break _L$2;
                      } else {
                        _labelled_block_result$3 = undefined;
                        break _L$3;
                      }
                    }
                  } else {
                    _labelled_block_result$2 = undefined;
                    break _L$2;
                  }
                }
              }
              continue;
            } else {
              _labelled_block_result$2 = undefined;
              break _L$2;
            }
          }
        } else {
          _labelled_block_result$2 = undefined;
          break _L$2;
        }
      }
      _accept_state_662 = 1;
      _match_end_663 = _cursor_657;
      _labelled_block_result$2 = undefined;
      break _L$2;
    }
    const _bind$4 = _accept_state_662;
    switch (_bind$4) {
      case 1: {
        const _p$3 = _match_end_663 - _scanner_data_start_661 | 0;
        ctx.offset = _p$3;
        return new _M0DTPC16result6ResultGsRPC14json10ParseErrorE2Ok(name);
      }
      case 0: {
        return new _M0DTPC16result6ResultGsRPC14json10ParseErrorE2Ok($panic("lexscan: cursor is inside a surrogate pair"));
      }
      default: {
        const _p$4 = _start_658 - _scanner_data_start_661 | 0;
        ctx.offset = _p$4;
        return _M0MPC14json12ParseContext17unexpected__tokenGsE(ctx);
      }
    }
  }
  function _M0MPC14json12ParseContext18stack__safe__parse(ctx, stack) {
    let _tmp;
    let _tmp$2 = stack;
    _L: while (true) {
      const stack$2 = _tmp$2;
      const _bind = _M0MPC14json12ParseContext10lex__value(ctx);
      let _bind$2;
      if (_bind.$tag === 1) {
        const _ok = _bind;
        _bind$2 = _ok._0;
      } else {
        return _bind;
      }
      let value;
      if (_bind$2 === undefined) {
        const _bind$3 = ctx.input;
        if (_bind$3.str.charCodeAt(_bind$3.start + (ctx.offset - 1 | 0) | 0) === 123) {
          const _bind$4 = [];
          const map = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
          if (_M0MPC14json12ParseContext26lex__empty__container__end(ctx, 125)) {
            value = new _M0DTPC14json4Json6Object(map);
          } else {
            const _bind$5 = _M0MPC14json12ParseContext19lex__property__name(ctx, map);
            let last_key;
            if (_bind$5.$tag === 1) {
              const _ok = _bind$5;
              last_key = _ok._0;
            } else {
              return _bind$5;
            }
            _tmp$2 = new _M0DTPC14json11ParserStack12InsideObject(map, last_key, stack$2);
            continue;
          }
        } else {
          const vec = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
          if (_M0MPC14json12ParseContext26lex__empty__container__end(ctx, 93)) {
            value = new _M0DTPC14json4Json5Array(vec);
          } else {
            _tmp$2 = new _M0DTPC14json11ParserStack11InsideArray(vec, stack$2);
            continue;
          }
        }
      } else {
        const _Some = _bind$2;
        value = _Some;
      }
      let _tmp$3 = value;
      let _tmp$4 = stack$2;
      _L$2: while (true) {
        const value$2 = _tmp$3;
        const stack$3 = _tmp$4;
        switch (stack$3.$tag) {
          case 0: {
            _tmp = value$2;
            break _L;
          }
          case 1: {
            const _InsideArray = stack$3;
            const _vec = _InsideArray._0;
            const _next = _InsideArray._1;
            _M0MPC15array5Array4pushGRPB5ArrayGdEE(_vec, value$2);
            const _scanner_data_510 = ctx.input;
            const _scanner_data_start_511 = _scanner_data_510.start;
            const _scan_cursor_522 = ctx.offset;
            if (_scan_cursor_522 >>> 0 > (_scanner_data_510.end - _scanner_data_510.start | 0) >>> 0) {
              $panic("lexscan: cursor is out of range");
            }
            let _cursor_507 = _scanner_data_start_511 + _scan_cursor_522 | 0;
            const _input_end_509 = _scanner_data_start_511 + (_scanner_data_510.end - _scanner_data_510.start | 0) | 0;
            const _start_508 = _cursor_507;
            let _accept_state_512 = -1;
            let _match_end_513 = -1;
            let _labelled_block_result;
            _L$3: {
              let _labelled_block_result$2;
              _L$4: {
                let _labelled_block_result$3;
                _L$5: {
                  if (_cursor_507 < _input_end_509) {
                    let _labelled_block_result$4;
                    _L$6: {
                      const _next_char_520 = _scanner_data_510.str.charCodeAt(_cursor_507);
                      _cursor_507 = _cursor_507 + 1 | 0;
                      if (_next_char_520 < 33) {
                        if (_next_char_520 < 13) {
                          if (_next_char_520 >= 9 && _next_char_520 <= 10) {
                            _labelled_block_result$4 = undefined;
                            break _L$6;
                          } else {
                            _labelled_block_result = undefined;
                            break _L$3;
                          }
                        } else {
                          if (_next_char_520 > 13) {
                            if (_next_char_520 < 32) {
                              _labelled_block_result = undefined;
                              break _L$3;
                            } else {
                              _labelled_block_result$4 = undefined;
                              break _L$6;
                            }
                          } else {
                            _labelled_block_result$4 = undefined;
                            break _L$6;
                          }
                        }
                      } else {
                        if (_next_char_520 > 43) {
                          if (_next_char_520 < 94) {
                            if (_next_char_520 < 45) {
                              _labelled_block_result$2 = undefined;
                              break _L$4;
                            } else {
                              if (_next_char_520 > 92) {
                                _labelled_block_result$3 = undefined;
                                break _L$5;
                              } else {
                                _labelled_block_result = undefined;
                                break _L$3;
                              }
                            }
                          } else {
                            if (_next_char_520 > 56319) {
                              if (_next_char_520 < 57344) {
                                _accept_state_512 = 0;
                                _match_end_513 = _cursor_507;
                                _labelled_block_result = undefined;
                                break _L$3;
                              } else {
                                _labelled_block_result = undefined;
                                break _L$3;
                              }
                            } else {
                              _labelled_block_result = undefined;
                              break _L$3;
                            }
                          }
                        } else {
                          _labelled_block_result = undefined;
                          break _L$3;
                        }
                      }
                    }
                    while (true) {
                      if (_cursor_507 < _input_end_509) {
                        let _labelled_block_result$5;
                        _L$7: {
                          const _next_char_518 = _scanner_data_510.str.charCodeAt(_cursor_507);
                          _cursor_507 = _cursor_507 + 1 | 0;
                          if (_next_char_518 < 32) {
                            if (_next_char_518 < 11) {
                              if (_next_char_518 < 9) {
                                _labelled_block_result = undefined;
                                break _L$3;
                              } else {
                                _labelled_block_result$5 = undefined;
                                break _L$7;
                              }
                            } else {
                              if (_next_char_518 > 12) {
                                if (_next_char_518 < 14) {
                                  _labelled_block_result$5 = undefined;
                                  break _L$7;
                                } else {
                                  _labelled_block_result = undefined;
                                  break _L$3;
                                }
                              } else {
                                _labelled_block_result = undefined;
                                break _L$3;
                              }
                            }
                          } else {
                            if (_next_char_518 > 32) {
                              if (_next_char_518 < 45) {
                                if (_next_char_518 < 44) {
                                  _labelled_block_result = undefined;
                                  break _L$3;
                                } else {
                                  _labelled_block_result$2 = undefined;
                                  break _L$4;
                                }
                              } else {
                                if (_next_char_518 > 92) {
                                  if (_next_char_518 < 94) {
                                    _labelled_block_result$3 = undefined;
                                    break _L$5;
                                  } else {
                                    _labelled_block_result = undefined;
                                    break _L$3;
                                  }
                                } else {
                                  _labelled_block_result = undefined;
                                  break _L$3;
                                }
                              }
                            } else {
                              _labelled_block_result$5 = undefined;
                              break _L$7;
                            }
                          }
                        }
                        continue;
                      } else {
                        _labelled_block_result = undefined;
                        break _L$3;
                      }
                    }
                  } else {
                    _labelled_block_result = undefined;
                    break _L$3;
                  }
                }
                _accept_state_512 = 1;
                _match_end_513 = _cursor_507;
                _labelled_block_result = undefined;
                break _L$3;
              }
              _accept_state_512 = 2;
              _match_end_513 = _cursor_507;
              _labelled_block_result = undefined;
              break _L$3;
            }
            const _bind$3 = _accept_state_512;
            switch (_bind$3) {
              case 2: {
                const _p = _match_end_513 - _scanner_data_start_511 | 0;
                ctx.offset = _p;
                _tmp$2 = stack$3;
                continue _L;
              }
              case 1: {
                const _p$2 = _match_end_513 - _scanner_data_start_511 | 0;
                ctx.offset = _p$2;
                _tmp$3 = new _M0DTPC14json4Json5Array(_vec);
                _tmp$4 = _next;
                continue _L$2;
              }
              case 0: {
                $panic("lexscan: cursor is inside a surrogate pair");
                break;
              }
              default: {
                const _p$3 = _start_508 - _scanner_data_start_511 | 0;
                ctx.offset = _p$3;
                const _bind$4 = _M0MPC14json12ParseContext17unexpected__tokenGuE(ctx);
                if (_bind$4.$tag === 1) {
                  const _ok = _bind$4;
                  _ok._0;
                } else {
                  return _bind$4;
                }
              }
            }
            break;
          }
          default: {
            const _InsideObject = stack$3;
            const _map = _InsideObject._0;
            const _last_key = _InsideObject._1;
            const _next$2 = _InsideObject._2;
            _M0MPB3Map3setGsRPC14json4JsonE(_map, _last_key, value$2);
            const _scanner_data_548 = ctx.input;
            const _scanner_data_start_549 = _scanner_data_548.start;
            const _scan_cursor_560 = ctx.offset;
            if (_scan_cursor_560 >>> 0 > (_scanner_data_548.end - _scanner_data_548.start | 0) >>> 0) {
              $panic("lexscan: cursor is out of range");
            }
            let _cursor_545 = _scanner_data_start_549 + _scan_cursor_560 | 0;
            const _input_end_547 = _scanner_data_start_549 + (_scanner_data_548.end - _scanner_data_548.start | 0) | 0;
            const _start_546 = _cursor_545;
            let _accept_state_550 = -1;
            let _match_end_551 = -1;
            let _labelled_block_result$2;
            _L$4: {
              let _labelled_block_result$3;
              _L$5: {
                let _labelled_block_result$4;
                _L$6: {
                  if (_cursor_545 < _input_end_547) {
                    let _labelled_block_result$5;
                    _L$7: {
                      const _next_char_558 = _scanner_data_548.str.charCodeAt(_cursor_545);
                      _cursor_545 = _cursor_545 + 1 | 0;
                      if (_next_char_558 < 33) {
                        if (_next_char_558 < 13) {
                          if (_next_char_558 >= 9 && _next_char_558 <= 10) {
                            _labelled_block_result$5 = undefined;
                            break _L$7;
                          } else {
                            _labelled_block_result$2 = undefined;
                            break _L$4;
                          }
                        } else {
                          if (_next_char_558 > 13) {
                            if (_next_char_558 < 32) {
                              _labelled_block_result$2 = undefined;
                              break _L$4;
                            } else {
                              _labelled_block_result$5 = undefined;
                              break _L$7;
                            }
                          } else {
                            _labelled_block_result$5 = undefined;
                            break _L$7;
                          }
                        }
                      } else {
                        if (_next_char_558 > 43) {
                          if (_next_char_558 < 126) {
                            if (_next_char_558 < 45) {
                              _labelled_block_result$3 = undefined;
                              break _L$5;
                            } else {
                              if (_next_char_558 > 124) {
                                _labelled_block_result$4 = undefined;
                                break _L$6;
                              } else {
                                _labelled_block_result$2 = undefined;
                                break _L$4;
                              }
                            }
                          } else {
                            if (_next_char_558 > 56319) {
                              if (_next_char_558 < 57344) {
                                _accept_state_550 = 0;
                                _match_end_551 = _cursor_545;
                                _labelled_block_result$2 = undefined;
                                break _L$4;
                              } else {
                                _labelled_block_result$2 = undefined;
                                break _L$4;
                              }
                            } else {
                              _labelled_block_result$2 = undefined;
                              break _L$4;
                            }
                          }
                        } else {
                          _labelled_block_result$2 = undefined;
                          break _L$4;
                        }
                      }
                    }
                    while (true) {
                      if (_cursor_545 < _input_end_547) {
                        let _labelled_block_result$6;
                        _L$8: {
                          const _next_char_556 = _scanner_data_548.str.charCodeAt(_cursor_545);
                          _cursor_545 = _cursor_545 + 1 | 0;
                          if (_next_char_556 < 32) {
                            if (_next_char_556 < 11) {
                              if (_next_char_556 < 9) {
                                _labelled_block_result$2 = undefined;
                                break _L$4;
                              } else {
                                _labelled_block_result$6 = undefined;
                                break _L$8;
                              }
                            } else {
                              if (_next_char_556 > 12) {
                                if (_next_char_556 < 14) {
                                  _labelled_block_result$6 = undefined;
                                  break _L$8;
                                } else {
                                  _labelled_block_result$2 = undefined;
                                  break _L$4;
                                }
                              } else {
                                _labelled_block_result$2 = undefined;
                                break _L$4;
                              }
                            }
                          } else {
                            if (_next_char_556 > 32) {
                              if (_next_char_556 < 45) {
                                if (_next_char_556 < 44) {
                                  _labelled_block_result$2 = undefined;
                                  break _L$4;
                                } else {
                                  _labelled_block_result$3 = undefined;
                                  break _L$5;
                                }
                              } else {
                                if (_next_char_556 > 124) {
                                  if (_next_char_556 < 126) {
                                    _labelled_block_result$4 = undefined;
                                    break _L$6;
                                  } else {
                                    _labelled_block_result$2 = undefined;
                                    break _L$4;
                                  }
                                } else {
                                  _labelled_block_result$2 = undefined;
                                  break _L$4;
                                }
                              }
                            } else {
                              _labelled_block_result$6 = undefined;
                              break _L$8;
                            }
                          }
                        }
                        continue;
                      } else {
                        _labelled_block_result$2 = undefined;
                        break _L$4;
                      }
                    }
                  } else {
                    _labelled_block_result$2 = undefined;
                    break _L$4;
                  }
                }
                _accept_state_550 = 1;
                _match_end_551 = _cursor_545;
                _labelled_block_result$2 = undefined;
                break _L$4;
              }
              _accept_state_550 = 2;
              _match_end_551 = _cursor_545;
              _labelled_block_result$2 = undefined;
              break _L$4;
            }
            const _bind$5 = _accept_state_550;
            switch (_bind$5) {
              case 2: {
                const _p$4 = _match_end_551 - _scanner_data_start_549 | 0;
                ctx.offset = _p$4;
                const _bind$6 = _M0MPC14json12ParseContext19lex__property__name(ctx, _map);
                let _tmp$5;
                if (_bind$6.$tag === 1) {
                  const _ok = _bind$6;
                  _tmp$5 = _ok._0;
                } else {
                  return _bind$6;
                }
                _InsideObject._1 = _tmp$5;
                _tmp$2 = stack$3;
                continue _L;
              }
              case 1: {
                const _p$5 = _match_end_551 - _scanner_data_start_549 | 0;
                ctx.offset = _p$5;
                _tmp$3 = new _M0DTPC14json4Json6Object(_map);
                _tmp$4 = _next$2;
                continue _L$2;
              }
              case 0: {
                $panic("lexscan: cursor is inside a surrogate pair");
                break;
              }
              default: {
                const _p$6 = _start_546 - _scanner_data_start_549 | 0;
                ctx.offset = _p$6;
                const _bind$7 = _M0MPC14json12ParseContext17unexpected__tokenGuE(ctx);
                if (_bind$7.$tag === 1) {
                  const _ok = _bind$7;
                  _ok._0;
                } else {
                  return _bind$7;
                }
              }
            }
          }
        }
        continue;
      }
      continue;
    }
    return new _M0DTPC16result6ResultGRPC14json4JsonRPC14json10ParseErrorE2Ok(_tmp);
  }
  function _M0MPC14json12ParseContext16parse__container(ctx, remaining_available_depth) {
    const _bind = ctx.input;
    if (_bind.str.charCodeAt(_bind.start + (ctx.offset - 1 | 0) | 0) === 123) {
      return _M0MPC14json12ParseContext13parse__object(ctx, remaining_available_depth);
    } else {
      return _M0MPC14json12ParseContext12parse__array(ctx, remaining_available_depth);
    }
  }
  function _M0MPC14json12ParseContext12parse__array(ctx, remaining_available_depth) {
    const vec = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
    if (_M0MPC14json12ParseContext26lex__empty__container__end(ctx, 93)) {
      return new _M0DTPC16result6ResultGRPC14json4JsonRPC14json10ParseErrorE2Ok(new _M0DTPC14json4Json5Array(vec));
    }
    if (remaining_available_depth <= 0) {
      const _bind = _M0MPC14json12ParseContext18stack__safe__parse(ctx, new _M0DTPC14json11ParserStack11InsideArray(vec, _M0DTPC14json11ParserStack9Outermost__));
      let _tmp;
      if (_bind.$tag === 1) {
        const _ok = _bind;
        _tmp = _ok._0;
      } else {
        return _bind;
      }
      return new _M0DTPC16result6ResultGRPC14json4JsonRPC14json10ParseErrorE2Ok(_tmp);
    }
    const child_remaining_available_depth = remaining_available_depth - 1 | 0;
    let _tmp;
    _L: while (true) {
      const _bind = _M0MPC14json12ParseContext10lex__value(ctx);
      let _bind$2;
      if (_bind.$tag === 1) {
        const _ok = _bind;
        _bind$2 = _ok._0;
      } else {
        return _bind;
      }
      let value;
      if (_bind$2 === undefined) {
        const _bind$3 = _M0MPC14json12ParseContext16parse__container(ctx, child_remaining_available_depth);
        if (_bind$3.$tag === 1) {
          const _ok = _bind$3;
          value = _ok._0;
        } else {
          return _bind$3;
        }
      } else {
        const _Some = _bind$2;
        value = _Some;
      }
      _M0MPC15array5Array4pushGRPB5ArrayGdEE(vec, value);
      const _scanner_data_590 = ctx.input;
      const _scanner_data_start_591 = _scanner_data_590.start;
      const _scan_cursor_602 = ctx.offset;
      if (_scan_cursor_602 >>> 0 > (_scanner_data_590.end - _scanner_data_590.start | 0) >>> 0) {
        $panic("lexscan: cursor is out of range");
      }
      let _cursor_587 = _scanner_data_start_591 + _scan_cursor_602 | 0;
      const _input_end_589 = _scanner_data_start_591 + (_scanner_data_590.end - _scanner_data_590.start | 0) | 0;
      const _start_588 = _cursor_587;
      let _accept_state_592 = -1;
      let _match_end_593 = -1;
      let _labelled_block_result;
      _L$2: {
        let _labelled_block_result$2;
        _L$3: {
          let _labelled_block_result$3;
          _L$4: {
            if (_cursor_587 < _input_end_589) {
              let _labelled_block_result$4;
              _L$5: {
                const _next_char_600 = _scanner_data_590.str.charCodeAt(_cursor_587);
                _cursor_587 = _cursor_587 + 1 | 0;
                if (_next_char_600 < 33) {
                  if (_next_char_600 < 13) {
                    if (_next_char_600 >= 9 && _next_char_600 <= 10) {
                      _labelled_block_result$4 = undefined;
                      break _L$5;
                    } else {
                      _labelled_block_result = undefined;
                      break _L$2;
                    }
                  } else {
                    if (_next_char_600 > 13) {
                      if (_next_char_600 < 32) {
                        _labelled_block_result = undefined;
                        break _L$2;
                      } else {
                        _labelled_block_result$4 = undefined;
                        break _L$5;
                      }
                    } else {
                      _labelled_block_result$4 = undefined;
                      break _L$5;
                    }
                  }
                } else {
                  if (_next_char_600 > 43) {
                    if (_next_char_600 < 94) {
                      if (_next_char_600 < 45) {
                        _labelled_block_result$2 = undefined;
                        break _L$3;
                      } else {
                        if (_next_char_600 > 92) {
                          _labelled_block_result$3 = undefined;
                          break _L$4;
                        } else {
                          _labelled_block_result = undefined;
                          break _L$2;
                        }
                      }
                    } else {
                      if (_next_char_600 > 56319) {
                        if (_next_char_600 < 57344) {
                          _accept_state_592 = 0;
                          _match_end_593 = _cursor_587;
                          _labelled_block_result = undefined;
                          break _L$2;
                        } else {
                          _labelled_block_result = undefined;
                          break _L$2;
                        }
                      } else {
                        _labelled_block_result = undefined;
                        break _L$2;
                      }
                    }
                  } else {
                    _labelled_block_result = undefined;
                    break _L$2;
                  }
                }
              }
              while (true) {
                if (_cursor_587 < _input_end_589) {
                  let _labelled_block_result$5;
                  _L$6: {
                    const _next_char_598 = _scanner_data_590.str.charCodeAt(_cursor_587);
                    _cursor_587 = _cursor_587 + 1 | 0;
                    if (_next_char_598 < 32) {
                      if (_next_char_598 < 11) {
                        if (_next_char_598 < 9) {
                          _labelled_block_result = undefined;
                          break _L$2;
                        } else {
                          _labelled_block_result$5 = undefined;
                          break _L$6;
                        }
                      } else {
                        if (_next_char_598 > 12) {
                          if (_next_char_598 < 14) {
                            _labelled_block_result$5 = undefined;
                            break _L$6;
                          } else {
                            _labelled_block_result = undefined;
                            break _L$2;
                          }
                        } else {
                          _labelled_block_result = undefined;
                          break _L$2;
                        }
                      }
                    } else {
                      if (_next_char_598 > 32) {
                        if (_next_char_598 < 45) {
                          if (_next_char_598 < 44) {
                            _labelled_block_result = undefined;
                            break _L$2;
                          } else {
                            _labelled_block_result$2 = undefined;
                            break _L$3;
                          }
                        } else {
                          if (_next_char_598 > 92) {
                            if (_next_char_598 < 94) {
                              _labelled_block_result$3 = undefined;
                              break _L$4;
                            } else {
                              _labelled_block_result = undefined;
                              break _L$2;
                            }
                          } else {
                            _labelled_block_result = undefined;
                            break _L$2;
                          }
                        }
                      } else {
                        _labelled_block_result$5 = undefined;
                        break _L$6;
                      }
                    }
                  }
                  continue;
                } else {
                  _labelled_block_result = undefined;
                  break _L$2;
                }
              }
            } else {
              _labelled_block_result = undefined;
              break _L$2;
            }
          }
          _accept_state_592 = 1;
          _match_end_593 = _cursor_587;
          _labelled_block_result = undefined;
          break _L$2;
        }
        _accept_state_592 = 2;
        _match_end_593 = _cursor_587;
        _labelled_block_result = undefined;
        break _L$2;
      }
      const _bind$3 = _accept_state_592;
      switch (_bind$3) {
        case 2: {
          const _p = _match_end_593 - _scanner_data_start_591 | 0;
          ctx.offset = _p;
          continue _L;
        }
        case 1: {
          const _p$2 = _match_end_593 - _scanner_data_start_591 | 0;
          ctx.offset = _p$2;
          _tmp = new _M0DTPC14json4Json5Array(vec);
          break _L;
        }
        case 0: {
          $panic("lexscan: cursor is inside a surrogate pair");
          break;
        }
        default: {
          const _p$3 = _start_588 - _scanner_data_start_591 | 0;
          ctx.offset = _p$3;
          const _bind$4 = _M0MPC14json12ParseContext17unexpected__tokenGuE(ctx);
          if (_bind$4.$tag === 1) {
            const _ok = _bind$4;
            _ok._0;
          } else {
            return _bind$4;
          }
        }
      }
      continue;
    }
    return new _M0DTPC16result6ResultGRPC14json4JsonRPC14json10ParseErrorE2Ok(_tmp);
  }
  function _M0MPC14json12ParseContext13parse__object(ctx, remaining_available_depth) {
    const _bind = [];
    const map = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
    if (_M0MPC14json12ParseContext26lex__empty__container__end(ctx, 125)) {
      return new _M0DTPC16result6ResultGRPC14json4JsonRPC14json10ParseErrorE2Ok(new _M0DTPC14json4Json6Object(map));
    }
    if (remaining_available_depth <= 0) {
      const _bind$2 = _M0MPC14json12ParseContext19lex__property__name(ctx, map);
      let name;
      if (_bind$2.$tag === 1) {
        const _ok = _bind$2;
        name = _ok._0;
      } else {
        return _bind$2;
      }
      const _bind$3 = _M0MPC14json12ParseContext18stack__safe__parse(ctx, new _M0DTPC14json11ParserStack12InsideObject(map, name, _M0DTPC14json11ParserStack9Outermost__));
      let _tmp;
      if (_bind$3.$tag === 1) {
        const _ok = _bind$3;
        _tmp = _ok._0;
      } else {
        return _bind$3;
      }
      return new _M0DTPC16result6ResultGRPC14json4JsonRPC14json10ParseErrorE2Ok(_tmp);
    }
    const child_remaining_available_depth = remaining_available_depth - 1 | 0;
    let _tmp;
    _L: while (true) {
      const _bind$2 = _M0MPC14json12ParseContext19lex__property__name(ctx, map);
      let name;
      if (_bind$2.$tag === 1) {
        const _ok = _bind$2;
        name = _ok._0;
      } else {
        return _bind$2;
      }
      const _bind$3 = _M0MPC14json12ParseContext10lex__value(ctx);
      let _bind$4;
      if (_bind$3.$tag === 1) {
        const _ok = _bind$3;
        _bind$4 = _ok._0;
      } else {
        return _bind$3;
      }
      let _tmp$2;
      if (_bind$4 === undefined) {
        const _bind$5 = _M0MPC14json12ParseContext16parse__container(ctx, child_remaining_available_depth);
        if (_bind$5.$tag === 1) {
          const _ok = _bind$5;
          _tmp$2 = _ok._0;
        } else {
          return _bind$5;
        }
      } else {
        const _Some = _bind$4;
        _tmp$2 = _Some;
      }
      _M0MPB3Map3setGsRPC14json4JsonE(map, name, _tmp$2);
      const _scanner_data_699 = ctx.input;
      const _scanner_data_start_700 = _scanner_data_699.start;
      const _scan_cursor_711 = ctx.offset;
      if (_scan_cursor_711 >>> 0 > (_scanner_data_699.end - _scanner_data_699.start | 0) >>> 0) {
        $panic("lexscan: cursor is out of range");
      }
      let _cursor_696 = _scanner_data_start_700 + _scan_cursor_711 | 0;
      const _input_end_698 = _scanner_data_start_700 + (_scanner_data_699.end - _scanner_data_699.start | 0) | 0;
      const _start_697 = _cursor_696;
      let _accept_state_701 = -1;
      let _match_end_702 = -1;
      let _labelled_block_result;
      _L$2: {
        let _labelled_block_result$2;
        _L$3: {
          let _labelled_block_result$3;
          _L$4: {
            if (_cursor_696 < _input_end_698) {
              let _labelled_block_result$4;
              _L$5: {
                const _next_char_709 = _scanner_data_699.str.charCodeAt(_cursor_696);
                _cursor_696 = _cursor_696 + 1 | 0;
                if (_next_char_709 < 33) {
                  if (_next_char_709 < 13) {
                    if (_next_char_709 >= 9 && _next_char_709 <= 10) {
                      _labelled_block_result$4 = undefined;
                      break _L$5;
                    } else {
                      _labelled_block_result = undefined;
                      break _L$2;
                    }
                  } else {
                    if (_next_char_709 > 13) {
                      if (_next_char_709 < 32) {
                        _labelled_block_result = undefined;
                        break _L$2;
                      } else {
                        _labelled_block_result$4 = undefined;
                        break _L$5;
                      }
                    } else {
                      _labelled_block_result$4 = undefined;
                      break _L$5;
                    }
                  }
                } else {
                  if (_next_char_709 > 43) {
                    if (_next_char_709 < 126) {
                      if (_next_char_709 < 45) {
                        _labelled_block_result$2 = undefined;
                        break _L$3;
                      } else {
                        if (_next_char_709 > 124) {
                          _labelled_block_result$3 = undefined;
                          break _L$4;
                        } else {
                          _labelled_block_result = undefined;
                          break _L$2;
                        }
                      }
                    } else {
                      if (_next_char_709 > 56319) {
                        if (_next_char_709 < 57344) {
                          _accept_state_701 = 0;
                          _match_end_702 = _cursor_696;
                          _labelled_block_result = undefined;
                          break _L$2;
                        } else {
                          _labelled_block_result = undefined;
                          break _L$2;
                        }
                      } else {
                        _labelled_block_result = undefined;
                        break _L$2;
                      }
                    }
                  } else {
                    _labelled_block_result = undefined;
                    break _L$2;
                  }
                }
              }
              while (true) {
                if (_cursor_696 < _input_end_698) {
                  let _labelled_block_result$5;
                  _L$6: {
                    const _next_char_707 = _scanner_data_699.str.charCodeAt(_cursor_696);
                    _cursor_696 = _cursor_696 + 1 | 0;
                    if (_next_char_707 < 32) {
                      if (_next_char_707 < 11) {
                        if (_next_char_707 < 9) {
                          _labelled_block_result = undefined;
                          break _L$2;
                        } else {
                          _labelled_block_result$5 = undefined;
                          break _L$6;
                        }
                      } else {
                        if (_next_char_707 > 12) {
                          if (_next_char_707 < 14) {
                            _labelled_block_result$5 = undefined;
                            break _L$6;
                          } else {
                            _labelled_block_result = undefined;
                            break _L$2;
                          }
                        } else {
                          _labelled_block_result = undefined;
                          break _L$2;
                        }
                      }
                    } else {
                      if (_next_char_707 > 32) {
                        if (_next_char_707 < 45) {
                          if (_next_char_707 < 44) {
                            _labelled_block_result = undefined;
                            break _L$2;
                          } else {
                            _labelled_block_result$2 = undefined;
                            break _L$3;
                          }
                        } else {
                          if (_next_char_707 > 124) {
                            if (_next_char_707 < 126) {
                              _labelled_block_result$3 = undefined;
                              break _L$4;
                            } else {
                              _labelled_block_result = undefined;
                              break _L$2;
                            }
                          } else {
                            _labelled_block_result = undefined;
                            break _L$2;
                          }
                        }
                      } else {
                        _labelled_block_result$5 = undefined;
                        break _L$6;
                      }
                    }
                  }
                  continue;
                } else {
                  _labelled_block_result = undefined;
                  break _L$2;
                }
              }
            } else {
              _labelled_block_result = undefined;
              break _L$2;
            }
          }
          _accept_state_701 = 1;
          _match_end_702 = _cursor_696;
          _labelled_block_result = undefined;
          break _L$2;
        }
        _accept_state_701 = 2;
        _match_end_702 = _cursor_696;
        _labelled_block_result = undefined;
        break _L$2;
      }
      const _bind$5 = _accept_state_701;
      switch (_bind$5) {
        case 2: {
          const _p = _match_end_702 - _scanner_data_start_700 | 0;
          ctx.offset = _p;
          continue _L;
        }
        case 1: {
          const _p$2 = _match_end_702 - _scanner_data_start_700 | 0;
          ctx.offset = _p$2;
          _tmp = new _M0DTPC14json4Json6Object(map);
          break _L;
        }
        case 0: {
          $panic("lexscan: cursor is inside a surrogate pair");
          break;
        }
        default: {
          const _p$3 = _start_697 - _scanner_data_start_700 | 0;
          ctx.offset = _p$3;
          const _bind$6 = _M0MPC14json12ParseContext17unexpected__tokenGuE(ctx);
          if (_bind$6.$tag === 1) {
            const _ok = _bind$6;
            _ok._0;
          } else {
            return _bind$6;
          }
        }
      }
      continue;
    }
    return new _M0DTPC16result6ResultGRPC14json4JsonRPC14json10ParseErrorE2Ok(_tmp);
  }
  function _M0FPC14json13parse_2einner(input, max_nesting_depth, reject_duplicate_keys, preserve_number_repr) {
    const ctx = _M0MPC14json12ParseContext12make_2einner(input, reject_duplicate_keys, preserve_number_repr);
    const _bind = _M0MPC14json12ParseContext10lex__value(ctx);
    let _bind$2;
    if (_bind.$tag === 1) {
      const _ok = _bind;
      _bind$2 = _ok._0;
    } else {
      return _bind;
    }
    let val;
    if (_bind$2 === undefined) {
      const _bind$3 = _M0MPC14json12ParseContext16parse__container(ctx, max_nesting_depth);
      if (_bind$3.$tag === 1) {
        const _ok = _bind$3;
        val = _ok._0;
      } else {
        return _bind$3;
      }
    } else {
      const _Some = _bind$2;
      val = _Some;
    }
    _M0MPC14json12ParseContext21lex__skip__whitespace(ctx);
    return ctx.offset >= ctx.end_offset ? new _M0DTPC16result6ResultGRPC14json4JsonRPC14json10ParseErrorE2Ok(val) : _M0MPC14json12ParseContext21invalid__char_2einnerGsE(ctx, 0);
  }
  function _M0FPC14json21first__escape__scalar(str, escape_slash, start, end) {
    let _tmp = start;
    while (true) {
      const i = _tmp;
      if (i < end) {
        const _p = str.charCodeAt(i);
        if (_p === 34 || (_p === 92 || (_p < 32 || escape_slash && _p === 47))) {
          return i;
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return end;
  }
  function _M0FPC14json13first__escape(str, escape_slash) {
    return _M0FPC14json21first__escape__scalar(str, escape_slash, 0, str.length);
  }
  function _M0FPC14json13write__escape(buf, code) {
    switch (code) {
      case 34: {
        const _p = "\\\"";
        buf.val = `${buf.val}${_p}`;
        return;
      }
      case 92: {
        const _p$2 = "\\\\";
        buf.val = `${buf.val}${_p$2}`;
        return;
      }
      case 47: {
        const _p$3 = "\\/";
        buf.val = `${buf.val}${_p$3}`;
        return;
      }
      case 10: {
        const _p$4 = "\\n";
        buf.val = `${buf.val}${_p$4}`;
        return;
      }
      case 13: {
        const _p$5 = "\\r";
        buf.val = `${buf.val}${_p$5}`;
        return;
      }
      case 8: {
        const _p$6 = "\\b";
        buf.val = `${buf.val}${_p$6}`;
        return;
      }
      case 9: {
        const _p$7 = "\\t";
        buf.val = `${buf.val}${_p$7}`;
        return;
      }
      case 12: {
        const _p$8 = "\\f";
        buf.val = `${buf.val}${_p$8}`;
        return;
      }
      default: {
        const _p$9 = "\\u00";
        buf.val = `${buf.val}${_p$9}`;
        _M0MPB13StringBuilder13write__objectGsE(buf, _M0MPC14byte4Byte7to__hex(code & 255));
        return;
      }
    }
  }
  function _M0FPC14json14write__escaped(buf, str, escape_slash) {
    const first = _M0FPC14json13first__escape(str, escape_slash);
    if (first === str.length) {
      buf.val = `${buf.val}${str}`;
      return undefined;
    }
    let run_start = 0;
    const _bind = str.length;
    let _tmp = first;
    while (true) {
      const i = _tmp;
      if (i < _bind) {
        const code = str.charCodeAt(i);
        if (code === 34 || (code === 92 || (code < 32 || escape_slash && code === 47))) {
          const _bind$2 = run_start;
          const _bind$3 = str.length;
          const _bind$4 = _M0MPC16string6String28unsafe__exact__start__offset(str, 0, _bind$3, _bind$2);
          const _bind$5 = _M0MPC16string6String26unsafe__exact__end__offset(str, 0, _bind$4, _bind$3, i);
          _M0IPB13StringBuilderPB6Logger11write__view(buf, new _M0TPC16string10StringView(str, _bind$4, _bind$5));
          _M0FPC14json13write__escape(buf, code);
          run_start = i + 1 | 0;
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    const _bind$2 = run_start;
    const _bind$3 = str.length;
    const _bind$4 = _M0MPC16string6String28unsafe__exact__start__offset(str, 0, _bind$3, _bind$2);
    _M0IPB13StringBuilderPB6Logger11write__view(buf, new _M0TPC16string10StringView(str, _bind$4, _bind$3));
  }
  function _M0FPC14json13write__indent(buf, cache, level, indent) {
    while (true) {
      if (cache.len <= level) {
        if (cache.len >= 1) {
          const _bind = cache.len - 1 | 0;
          const _last = cache.buf[_bind];
          _M0MPC15array5Array4pushGRPB5ArrayGdEE(cache, `${_last}${_M0MPC16string6String6repeat(" ", indent)}`);
        } else {
          _M0MPC15array5Array4pushGRPB5ArrayGdEE(cache, "\n");
        }
        continue;
      } else {
        break;
      }
    }
    if (level < 0 || level >= cache.len) {
      $panic();
    }
    const _p = cache.buf[level];
    buf.val = `${buf.val}${_p}`;
  }
  function _M0MPC14json4Json17stringify_2einner(self, escape_slash, indent, replacer) {
    const buf = _M0MPB13StringBuilder21StringBuilder_2einner(0);
    const indent_cache = new _M0TPB5ArrayGsE([], 0);
    const stack = new _M0TPB5ArrayGRPC14json10WriteFrameE([], 0);
    let depth = 0;
    let _tmp = self;
    _L: while (true) {
      const x = _tmp;
      if (x === undefined) {
        if (stack.len === 0) {
          break;
        } else {
          const _bind = stack.len - 1 | 0;
          const _x = stack.buf[_bind];
          if (_x.$tag === 0) {
            const _Array = _x;
            const _arr = _Array._0;
            const _i = _Array._1;
            if (_i < _arr.len) {
              if (_i < 0 || _i >= _arr.len) {
                $panic();
              }
              const element = _arr.buf[_i];
              _Array._1 = _i + 1 | 0;
              if (_i > 0) {
                _M0IPB13StringBuilderPB6Logger11write__char(buf, 44);
                if (indent > 0) {
                  _M0FPC14json13write__indent(buf, indent_cache, depth, indent);
                }
              }
              _tmp = element;
              continue;
            } else {
              depth = depth - 1 | 0;
              _M0MPC15array5Array3popGRP410yangyiding15cairn_2dmeasure3src4core9BIntervalE(stack);
              if (indent > 0) {
                _M0FPC14json13write__indent(buf, indent_cache, depth, indent);
              }
              _M0IPB13StringBuilderPB6Logger11write__char(buf, 93);
              _tmp = undefined;
              continue;
            }
          } else {
            const _Object = _x;
            const _iterator = _Object._0;
            const _first = _Object._1;
            const _bind$2 = _M0MPB4Iter4nextGUsRPC14json4JsonEE(_iterator);
            if (_bind$2 === undefined) {
              depth = depth - 1 | 0;
              _M0MPC15array5Array3popGRP410yangyiding15cairn_2dmeasure3src4core9BIntervalE(stack);
              if (indent > 0 && !_first) {
                _M0FPC14json13write__indent(buf, indent_cache, depth, indent);
              }
              _M0IPB13StringBuilderPB6Logger11write__char(buf, 125);
              _tmp = undefined;
              continue;
            } else {
              const _Some = _bind$2;
              const _x$2 = _Some;
              const _k = _x$2._0;
              const _v = _x$2._1;
              let v2 = _v;
              if (replacer === undefined) {
              } else {
                const _Some$2 = replacer;
                const _replacer = _Some$2;
                const _func = _replacer.f;
                const _bind$3 = _func(_k, _v);
                if (_bind$3 === undefined) {
                  _tmp = undefined;
                  continue;
                } else {
                  const _Some$3 = _bind$3;
                  const _v$2 = _Some$3;
                  v2 = _v$2;
                }
              }
              if (!_first) {
                _M0IPB13StringBuilderPB6Logger11write__char(buf, 44);
              }
              if (indent > 0) {
                _M0FPC14json13write__indent(buf, indent_cache, depth, indent);
              }
              _M0IPB13StringBuilderPB6Logger11write__char(buf, 34);
              _M0FPC14json14write__escaped(buf, _k, escape_slash);
              const _p = "\":";
              buf.val = `${buf.val}${_p}`;
              if (indent > 0) {
                _M0IPB13StringBuilderPB6Logger11write__char(buf, 32);
              }
              _Object._1 = false;
              _tmp = v2;
              continue;
            }
          }
        }
      } else {
        const _Some = x;
        const _value = _Some;
        switch (_value.$tag) {
          case 6: {
            const _Object = _value;
            const _members = _Object._0;
            if (_members.size === 0) {
              const _p = "{}";
              buf.val = `${buf.val}${_p}`;
            } else {
              depth = depth + 1 | 0;
              _M0IPB13StringBuilderPB6Logger11write__char(buf, 123);
              _M0MPC15array5Array4pushGRPB5ArrayGdEE(stack, new _M0DTPC14json10WriteFrame6Object(_M0MPB3Map4iterGsRPC14json4JsonE(_members), true));
            }
            break;
          }
          case 5: {
            const _Array = _value;
            const _arr = _Array._0;
            if (_arr.len === 0) {
              const _p = "[]";
              buf.val = `${buf.val}${_p}`;
            } else {
              depth = depth + 1 | 0;
              _M0IPB13StringBuilderPB6Logger11write__char(buf, 91);
              if (indent > 0) {
                _M0FPC14json13write__indent(buf, indent_cache, depth, indent);
              }
              _M0MPC15array5Array4pushGRPB5ArrayGdEE(stack, new _M0DTPC14json10WriteFrame5Array(_arr, 0));
            }
            break;
          }
          case 4: {
            const _String = _value;
            const _s = _String._0;
            _M0IPB13StringBuilderPB6Logger11write__char(buf, 34);
            _M0FPC14json14write__escaped(buf, _s, escape_slash);
            _M0IPB13StringBuilderPB6Logger11write__char(buf, 34);
            break;
          }
          case 3: {
            const _Number = _value;
            const _n = _Number._0;
            const _repr = _Number._1;
            if (_repr === undefined) {
              if (!(_n >= _M0FPB18double__min__value && _n <= _M0FPB18double__max__value)) {
                _tmp = _M0MPC14json4Json4JsonGdE(_n);
                continue _L;
              } else {
                _M0MPB13StringBuilder13write__objectGdE(buf, _n);
              }
            } else {
              const _Some$2 = _repr;
              const _r = _Some$2;
              buf.val = `${buf.val}${_r}`;
            }
            break;
          }
          case 1: {
            const _p = "true";
            buf.val = `${buf.val}${_p}`;
            break;
          }
          case 2: {
            const _p$2 = "false";
            buf.val = `${buf.val}${_p$2}`;
            break;
          }
          default: {
            const _p$3 = "null";
            buf.val = `${buf.val}${_p$3}`;
          }
        }
        _tmp = undefined;
        continue;
      }
    }
    return buf.val;
  }
  function _M0IPC16bigint6BigIntPB7Compare7compare(self, other) {
    return _M0MPC16bigint6BigInt11compare__js(self, other);
  }
  function _M0IPC16bigint6BigIntPB3Neg3neg(self) {
    return _M0MPC16bigint6BigInt12op__neg__ffi(self);
  }
  function _M0IPC16bigint6BigIntPB3Add3add(self, other) {
    return _M0MPC16bigint6BigInt12op__add__ffi(self, other);
  }
  function _M0IPC16bigint6BigIntPB3Sub3sub(self, other) {
    return _M0MPC16bigint6BigInt12op__sub__ffi(self, other);
  }
  function _M0IPC16bigint6BigIntPB3Mul3mul(self, other) {
    return _M0MPC16bigint6BigInt12op__mul__ffi(self, other);
  }
  function _M0IPC16bigint6BigIntPB3Div3div(self, other) {
    return _M0MPC16bigint6BigInt12op__div__ffi(self, other);
  }
  function _M0IPC16bigint6BigIntPB3Mod3mod(self, other) {
    return _M0MPC16bigint6BigInt12op__mod__ffi(self, other);
  }
  function _M0MPC16bigint6BigInt8div__rem(self, other) {
    return { _0: _M0IPC16bigint6BigIntPB3Div3div(self, other), _1: _M0IPC16bigint6BigIntPB3Mod3mod(self, other) };
  }
  function _M0IPC16bigint6BigIntPB3Shl3shl(self, n) {
    if (n < 0) {
      $panic("negative shift count");
    }
    return _M0MPC16bigint6BigInt7js__shl(self, n);
  }
  function _M0IPC16bigint6BigIntPB3Shr3shr(self, n) {
    if (n < 0) {
      $panic("negative shift count");
    }
    return _M0MPC16bigint6BigInt7js__shr(self, n);
  }
  function _M0MPC16bigint6BigInt10to__uint64(self) {
    const hi = _M0MPC16bigint6BigInt8to__uint(_M0IPC16bigint6BigIntPB3Shr3shr(self, 32));
    const lo = _M0MPC16bigint6BigInt8to__uint(self);
    return BigInt.asUintN(64, BigInt.asUintN(64, BigInt.asUintN(64, BigInt(hi >>> 0)) << BigInt(32 & 63)) | BigInt.asUintN(64, BigInt(lo >>> 0)));
  }
  function _M0MPC16bigint6BigInt3abs(self) {
    return _M0FPC16bigint7is__neg(self) ? _M0IPC16bigint6BigIntPB3Neg3neg(self) : self;
  }
  function _M0FPC14math3sin(_tmp) {
    return Math.sin(_tmp);
  }
  function _M0FPC14math3cos(_tmp) {
    return Math.cos(_tmp);
  }
  function _M0FPC14math6scalbn(x, exp) {
    let n = exp;
    let y = x;
    if (n > 1023) {
      y = y * 8.98846567431158e+307;
      n = n - 1023 | 0;
      if (n > 1023) {
        y = y * 8.98846567431158e+307;
        n = n - 1023 | 0;
        if (n > 1023) {
          n = 1023;
        }
      }
    } else {
      if (n < -1022) {
        y = y * 2.0041683600089728e-292;
        n = n + 969 | 0;
        if (n < -1022) {
          y = y * 2.0041683600089728e-292;
          n = n + 969 | 0;
          if (n < -1022) {
            n = -1022;
          }
        }
      }
    }
    const _p = 1023 + n | 0;
    const ui = BigInt.asUintN(64, BigInt.asUintN(64, BigInt(_p)) << BigInt(52 & 63));
    return y * $i64_reinterpret_f64(ui);
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core15b__unit__lookup(name) {
    const _bind = _M0FP410yangyiding15cairn_2dmeasure3src4core13b__unit__defs.len;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < _bind) {
        if (i < 0 || i >= _M0FP410yangyiding15cairn_2dmeasure3src4core13b__unit__defs.len) {
          $panic();
        }
        const _bind$2 = _M0FP410yangyiding15cairn_2dmeasure3src4core13b__unit__defs.buf[i];
        const _n = _bind$2._0;
        const _f = _bind$2._1;
        const _d = _bind$2._2;
        if (_n === name) {
          return { _0: _f, _1: _d };
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return undefined;
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core15is__known__unit(name) {
    const _bind = _M0FP410yangyiding15cairn_2dmeasure3src4core15b__unit__lookup(name);
    return !(_bind === undefined);
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core14b__levenshtein(a, b) {
    const ca = _M0MPC16string6String9to__array(a);
    const cb = _M0MPC16string6String9to__array(b);
    const n = ca.len;
    const m = cb.len;
    if (n === 0) {
      return m;
    }
    if (m === 0) {
      return n;
    }
    let prev = _M0MPC15array5Array4makeGiE(m + 1 | 0, 0);
    let _tmp = 0;
    let _tmp$2 = 0 <= m;
    while (true) {
      const j = _tmp;
      const _more = _tmp$2;
      if (_more) {
        const _bind = prev;
        if (j < 0 || j >= _bind.len) {
          $panic();
        }
        _bind.buf[j] = j;
        _tmp = j + 1 | 0;
        _tmp$2 = j < m;
        continue;
      } else {
        break;
      }
    }
    let _tmp$3 = 1;
    let _tmp$4 = 1 <= n;
    while (true) {
      const i = _tmp$3;
      const _more = _tmp$4;
      if (_more) {
        const cur = _M0MPC15array5Array4makeGiE(m + 1 | 0, 0);
        if (0 >= cur.len) {
          $panic();
        }
        cur.buf[0] = i;
        let _tmp$5 = 1;
        let _tmp$6 = 1 <= m;
        while (true) {
          const j = _tmp$5;
          const _more$2 = _tmp$6;
          if (_more$2) {
            let cost;
            const _bind = i - 1 | 0;
            if (_bind < 0 || _bind >= ca.len) {
              $panic();
            }
            const _tmp$7 = ca.buf[_bind];
            const _bind$2 = j - 1 | 0;
            if (_bind$2 < 0 || _bind$2 >= cb.len) {
              $panic();
            }
            if (_tmp$7 === cb.buf[_bind$2]) {
              cost = 0;
            } else {
              cost = 1;
            }
            const _bind$3 = prev;
            if (j < 0 || j >= _bind$3.len) {
              $panic();
            }
            const v1 = _bind$3.buf[j] + 1 | 0;
            const _bind$4 = j - 1 | 0;
            if (_bind$4 < 0 || _bind$4 >= cur.len) {
              $panic();
            }
            const v2 = cur.buf[_bind$4] + 1 | 0;
            const _bind$5 = prev;
            const _bind$6 = j - 1 | 0;
            if (_bind$6 < 0 || _bind$6 >= _bind$5.len) {
              $panic();
            }
            const v3 = _bind$5.buf[_bind$6] + cost | 0;
            const mn = v1 < v2 ? v1 : v2;
            const _bind$7 = mn < v3 ? mn : v3;
            if (j < 0 || j >= cur.len) {
              $panic();
            }
            cur.buf[j] = _bind$7;
            _tmp$5 = j + 1 | 0;
            _tmp$6 = j < m;
            continue;
          } else {
            break;
          }
        }
        prev = cur;
        _tmp$3 = i + 1 | 0;
        _tmp$4 = i < n;
        continue;
      } else {
        break;
      }
    }
    const _bind = prev;
    if (m < 0 || m >= _bind.len) {
      $panic();
    }
    return _bind.buf[m];
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core14nearest__units(name) {
    const scored = new _M0TPB5ArrayGUisEE([], 0);
    const _bind = _M0FP410yangyiding15cairn_2dmeasure3src4core14b__unit__names.len;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < _bind) {
        if (i < 0 || i >= _M0FP410yangyiding15cairn_2dmeasure3src4core14b__unit__names.len) {
          $panic();
        }
        const u = _M0FP410yangyiding15cairn_2dmeasure3src4core14b__unit__names.buf[i];
        _M0MPC15array5Array4pushGRPB5ArrayGdEE(scored, { _0: _M0FP410yangyiding15cairn_2dmeasure3src4core14b__levenshtein(name, u), _1: u });
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    _M0MPC15array5Array8sort__byGUisEE(scored, (x, y) => {
      if (x._0 !== y._0) {
        return $compare_int(x._0, y._0);
      }
      if (x._1.length !== y._1.length) {
        return $compare_int(x._1.length, y._1.length);
      }
      return _M0IPC16string6StringPB7Compare7compare(x._1, y._1);
    });
    const out = new _M0TPB5ArrayGsE([], 0);
    const _bind$2 = scored.len;
    let _tmp$2 = 0;
    while (true) {
      const i = _tmp$2;
      if (i < _bind$2) {
        if (out.len >= 3) {
          break;
        }
        if (i < 0 || i >= scored.len) {
          $panic();
        }
        _M0MPC15array5Array4pushGRPB5ArrayGdEE(out, scored.buf[i]._1);
        _tmp$2 = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return out;
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core16b__nearest__hint(name) {
    const c = _M0FP410yangyiding15cairn_2dmeasure3src4core14nearest__units(name);
    if (c.len === 0) {
      return "";
    }
    let s = ",最近的候选:";
    const _bind = c.len;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < _bind) {
        if (i > 0) {
          s = `${s}、`;
        }
        const _tmp$2 = s;
        if (i < 0 || i >= c.len) {
          $panic();
        }
        s = `${_tmp$2}${c.buf[i]}`;
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return s;
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core23b__pow__double__checked(base, exp) {
    if (exp === 0) {
      return _M0FP410yangyiding15cairn_2dmeasure3src4core23b__pow__double__checkedN6constrS3593;
    }
    const neg = exp < 0;
    let k = neg ? BigInt.asUintN(64, -BigInt.asUintN(64, BigInt(exp))) : BigInt.asUintN(64, BigInt(exp));
    let result = 1;
    let b = base;
    while (true) {
      if (BigInt.asIntN(64, k) > BigInt.asIntN(64, 0n)) {
        if (BigInt.asUintN(64, BigInt.asUintN(64, k & 1n)) === BigInt.asUintN(64, 1n)) {
          result = result * b;
          const _p = result;
          if (!(_p >= _M0FPB18double__min__value && _p <= _M0FPB18double__max__value)) {
            return _M0DTPC16option6OptionGdE4None__;
          }
        }
        k = BigInt.asUintN(64, BigInt.asIntN(64, k) >> BigInt(1 & 63));
        if (BigInt.asIntN(64, k) > BigInt.asIntN(64, 0n)) {
          b = b * b;
          const _p = b;
          if (!(_p >= _M0FPB18double__min__value && _p <= _M0FPB18double__max__value)) {
            return _M0DTPC16option6OptionGdE4None__;
          }
        }
        continue;
      } else {
        break;
      }
    }
    if (neg) {
      if (result === 0) {
        return _M0DTPC16option6OptionGdE4None__;
      }
      result = 1 / result;
      const _p = result;
      if (!(_p >= _M0FPB18double__min__value && _p <= _M0FPB18double__max__value)) {
        return _M0DTPC16option6OptionGdE4None__;
      }
    }
    return new _M0DTPC16option6OptionGdE4Some(result);
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core12unit__factor(atoms) {
    let f = 1;
    const _bind = atoms.len;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < _bind) {
        if (i < 0 || i >= atoms.len) {
          $panic();
        }
        const a = atoms.buf[i];
        const _bind$2 = _M0FP410yangyiding15cairn_2dmeasure3src4core15b__unit__lookup(a.name);
        if (_bind$2 === undefined) {
          return new _M0DTPB6ResultGdsE3Err(`未知的单位 ${a.name}${_M0FP410yangyiding15cairn_2dmeasure3src4core16b__nearest__hint(a.name)}`);
        } else {
          const _Some = _bind$2;
          const _x = _Some;
          const _fac = _x._0;
          if (a.power !== 0) {
            const _bind$3 = _M0FP410yangyiding15cairn_2dmeasure3src4core23b__pow__double__checked(_fac, a.power);
            if (_bind$3.$tag === 1) {
              const _Some$2 = _bind$3;
              const _v = _Some$2._0;
              f = f * _v;
            } else {
              return new _M0DTPB6ResultGdsE3Err(`单位 ${a.name}^${_M0MPC13int3Int18to__string_2einner(a.power, 10)} 的换算倍率超出范围`);
            }
          }
        }
        const _p = f;
        if (!(_p >= _M0FPB18double__min__value && _p <= _M0FPB18double__max__value)) {
          return _M0FP410yangyiding15cairn_2dmeasure3src4core12unit__factorN6constrS3601;
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    let _tmp$2;
    if (!(f > 0)) {
      _tmp$2 = true;
    } else {
      const _p = f;
      _tmp$2 = !(_p >= _M0FPB18double__min__value && _p <= _M0FPB18double__max__value);
    }
    if (_tmp$2) {
      return _M0FP410yangyiding15cairn_2dmeasure3src4core12unit__factorN6constrS3602;
    }
    return new _M0DTPB6ResultGdsE2Ok(f);
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core20b__unit__dim__vector(atoms) {
    let dm = 0n;
    let dk = 0n;
    let ds = 0n;
    const _bind = atoms.len;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < _bind) {
        if (i < 0 || i >= atoms.len) {
          $panic();
        }
        const a = atoms.buf[i];
        const _bind$2 = _M0FP410yangyiding15cairn_2dmeasure3src4core15b__unit__lookup(a.name);
        if (_bind$2 === undefined) {
          return new _M0DTPB6ResultGUlllEsE3Err(`未知的单位 ${a.name}${_M0FP410yangyiding15cairn_2dmeasure3src4core16b__nearest__hint(a.name)}`);
        } else {
          const _Some = _bind$2;
          const _x = _Some;
          const _base = _x._1;
          const p = BigInt.asUintN(64, BigInt(a.power));
          if (_base === "m") {
            dm = BigInt.asUintN(64, dm + p);
          } else {
            if (_base === "kg") {
              dk = BigInt.asUintN(64, dk + p);
            } else {
              ds = BigInt.asUintN(64, ds + p);
            }
          }
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return new _M0DTPB6ResultGUlllEsE2Ok({ _0: dm, _1: dk, _2: ds });
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core14unit__dim__key(atoms) {
    const _bind = _M0FP410yangyiding15cairn_2dmeasure3src4core20b__unit__dim__vector(atoms);
    if (_bind.$tag === 0) {
      const _Err = _bind;
      const _e = _Err._0;
      return new _M0DTPB6ResultGssE3Err(_e);
    } else {
      const _Ok = _bind;
      const _x = _Ok._0;
      const _dm = _x._0;
      const _dk = _x._1;
      const _ds = _x._2;
      const parts = new _M0TPB5ArrayGsE([], 0);
      if (BigInt.asUintN(64, _dm) !== BigInt.asUintN(64, 0n)) {
        _M0MPC15array5Array4pushGRPB5ArrayGdEE(parts, `m^${_M0MPC15int645Int6418to__string_2einner(_dm, 10)}`);
      }
      if (BigInt.asUintN(64, _dk) !== BigInt.asUintN(64, 0n)) {
        _M0MPC15array5Array4pushGRPB5ArrayGdEE(parts, `kg^${_M0MPC15int645Int6418to__string_2einner(_dk, 10)}`);
      }
      if (BigInt.asUintN(64, _ds) !== BigInt.asUintN(64, 0n)) {
        _M0MPC15array5Array4pushGRPB5ArrayGdEE(parts, `s^${_M0MPC15int645Int6418to__string_2einner(_ds, 10)}`);
      }
      return new _M0DTPB6ResultGssE2Ok(_M0MPC15array5Array4joinGsE(parts, _M0FP410yangyiding15cairn_2dmeasure3src4core14unit__dim__keyN6recordS3629));
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core13unit__display(atoms) {
    const names = new _M0TPB5ArrayGsE([], 0);
    const powers = new _M0TPB5ArrayGlE([], 0);
    const _bind = atoms.len;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < _bind) {
        if (i < 0 || i >= atoms.len) {
          $panic();
        }
        const a = atoms.buf[i];
        let idx = -1;
        const _bind$2 = names.len;
        let _tmp$2 = 0;
        while (true) {
          const j = _tmp$2;
          if (j < _bind$2) {
            if (j < 0 || j >= names.len) {
              $panic();
            }
            if (names.buf[j] === a.name) {
              idx = j;
              break;
            }
            _tmp$2 = j + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        if (idx >= 0) {
          const _bind$3 = idx;
          const _bind$4 = idx;
          if (_bind$4 < 0 || _bind$4 >= powers.len) {
            $panic();
          }
          const _bind$5 = BigInt.asUintN(64, powers.buf[_bind$4] + BigInt.asUintN(64, BigInt(a.power)));
          if (_bind$3 < 0 || _bind$3 >= powers.len) {
            $panic();
          }
          powers.buf[_bind$3] = _bind$5;
        } else {
          _M0MPC15array5Array4pushGRPB5ArrayGdEE(names, a.name);
          _M0MPC15array5Array4pushGRPB5ArrayGdEE(powers, BigInt.asUintN(64, BigInt(a.power)));
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    const pos = new _M0TPB5ArrayGsE([], 0);
    const neg = new _M0TPB5ArrayGsE([], 0);
    const _bind$2 = names.len;
    let _tmp$2 = 0;
    while (true) {
      const i = _tmp$2;
      if (i < _bind$2) {
        if (i < 0 || i >= powers.len) {
          $panic();
        }
        const p = powers.buf[i];
        if (BigInt.asIntN(64, p) > BigInt.asIntN(64, 0n)) {
          let _tmp$3;
          if (BigInt.asUintN(64, p) === BigInt.asUintN(64, 1n)) {
            if (i < 0 || i >= names.len) {
              $panic();
            }
            _tmp$3 = names.buf[i];
          } else {
            if (i < 0 || i >= names.len) {
              $panic();
            }
            _tmp$3 = `${names.buf[i]}^${_M0MPC15int645Int6418to__string_2einner(p, 10)}`;
          }
          _M0MPC15array5Array4pushGRPB5ArrayGdEE(pos, _tmp$3);
        } else {
          if (BigInt.asIntN(64, p) < BigInt.asIntN(64, 0n)) {
            const q = BigInt.asUintN(64, -p);
            let _tmp$3;
            if (BigInt.asUintN(64, q) === BigInt.asUintN(64, 1n)) {
              if (i < 0 || i >= names.len) {
                $panic();
              }
              _tmp$3 = names.buf[i];
            } else {
              if (i < 0 || i >= names.len) {
                $panic();
              }
              _tmp$3 = `${names.buf[i]}^${_M0MPC15int645Int6418to__string_2einner(q, 10)}`;
            }
            _M0MPC15array5Array4pushGRPB5ArrayGdEE(neg, _tmp$3);
          }
        }
        _tmp$2 = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    if (pos.len === 0 && neg.len === 0) {
      return "";
    }
    let s = pos.len === 0 ? "1" : _M0MPC15array5Array4joinGsE(pos, _M0FP410yangyiding15cairn_2dmeasure3src4core13unit__displayN6recordS3640);
    const _bind$3 = neg.len;
    let _tmp$3 = 0;
    while (true) {
      const i = _tmp$3;
      if (i < _bind$3) {
        const _tmp$4 = s;
        if (i < 0 || i >= neg.len) {
          $panic();
        }
        s = `${_tmp$4}/${neg.buf[i]}`;
        _tmp$3 = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return s;
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core4jnum(d) {
    const _p = undefined;
    return new _M0DTPC14json4Json6Number(d, _p);
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core4jobj(fields) {
    const _bind = [];
    const m = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
    const _bind$2 = fields.len;
    const _bind$3 = fields.buf;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind$2) {
        const pair = _bind$3[_];
        _M0MPB3Map3setGsRPC14json4JsonE(m, pair._0, pair._1);
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return new _M0DTPC14json4Json6Object(m);
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core4jstr(s) {
    return new _M0DTPC14json4Json6String(s);
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core14diag__to__json(d) {
    return _M0FP410yangyiding15cairn_2dmeasure3src4core4jobj(new _M0TPB5ArrayGUsRPC14json4JsonEE([{ _0: "code", _1: _M0FP410yangyiding15cairn_2dmeasure3src4core4jstr(d.code) }, { _0: "cell", _1: _M0FP410yangyiding15cairn_2dmeasure3src4core4jstr(d.cell) }, { _0: "line", _1: _M0FP410yangyiding15cairn_2dmeasure3src4core4jnum(d.line + 0) }, { _0: "col_start", _1: _M0FP410yangyiding15cairn_2dmeasure3src4core4jnum(d.col_start + 0) }, { _0: "col_end", _1: _M0FP410yangyiding15cairn_2dmeasure3src4core4jnum(d.col_end + 0) }, { _0: "message", _1: _M0FP410yangyiding15cairn_2dmeasure3src4core4jstr(d.message) }, { _0: "hint", _1: _M0FP410yangyiding15cairn_2dmeasure3src4core4jstr(d.hint) }], 7));
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core5jbool(b) {
    return b ? _M0DTPC14json4Json4True__ : _M0DTPC14json4Json5False__;
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core22errors__only__response(errors) {
    const _tmp = { _0: "ok", _1: _M0FP410yangyiding15cairn_2dmeasure3src4core5jbool(false) };
    const _p = _M0MPC15array5Array20unsafe__make__uninitGlE(errors.len);
    const _p$2 = errors.len;
    const _p$3 = errors.buf;
    let _tmp$2 = 0;
    while (true) {
      const _p$4 = _tmp$2;
      if (_p$4 < _p$2) {
        const _p$5 = _p$3[_p$4];
        const _p$6 = _M0FP410yangyiding15cairn_2dmeasure3src4core14diag__to__json(_p$5);
        _p.buf[_p$4] = _p$6;
        _tmp$2 = _p$4 + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    const _p$4 = _p;
    return _M0MPC14json4Json17stringify_2einner(_M0FP410yangyiding15cairn_2dmeasure3src4core4jobj(new _M0TPB5ArrayGUsRPC14json4JsonEE([_tmp, { _0: "errors", _1: new _M0DTPC14json4Json5Array(_p$4) }], 2)), false, 0, undefined);
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core10file__diag(message, hint) {
    return new _M0TP410yangyiding15cairn_2dmeasure3src4core10Diagnostic("file", "", 1, 1, 1, message, hint);
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core14convert__error(code, message, hint) {
    return _M0FP410yangyiding15cairn_2dmeasure3src4core22errors__only__response(new _M0TPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE([new _M0TP410yangyiding15cairn_2dmeasure3src4core10Diagnostic(code, "convert", 1, 1, 1, message, hint)], 1));
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core15language__error(req, strict) {
    const _bind = _M0MPB3Map3getGsRPC14json4JsonE(req, "language");
    if (_bind === undefined) {
      return strict ? _M0FP410yangyiding15cairn_2dmeasure3src4core10file__diag("请求缺少字段 language(应为 \"0.1\")", "示例:{\"op\":\"run\",\"language\":\"0.1\",\"cells\":[]}") : undefined;
    } else {
      const _Some = _bind;
      const _x = _Some;
      if (_x.$tag === 4) {
        const _String = _x;
        const _s = _String._0;
        return _s === "0.1" ? undefined : _M0FP410yangyiding15cairn_2dmeasure3src4core10file__diag(`不支持的 language 版本 ${_s}:本实现只支持 \"0.1\"`, "把 language 改为 \"0.1\"");
      } else {
        return _M0FP410yangyiding15cairn_2dmeasure3src4core10file__diag("字段 language 必须是字符串 \"0.1\"", "把 language 改为 \"0.1\"");
      }
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core26b__fold__if__dimensionless(atoms) {
    const _bind = _M0FP410yangyiding15cairn_2dmeasure3src4core20b__unit__dim__vector(atoms);
    if (_bind.$tag === 1) {
      const _Ok = _bind;
      const _x = _Ok._0;
      const _dm = _x._0;
      const _dk = _x._1;
      const _ds = _x._2;
      return BigInt.asUintN(64, _dm) === BigInt.asUintN(64, 0n) && (BigInt.asUintN(64, _dk) === BigInt.asUintN(64, 0n) && BigInt.asUintN(64, _ds) === BigInt.asUintN(64, 0n)) ? new _M0TPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core8UnitAtomE([], 0) : atoms;
    } else {
      return atoms;
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core19b__normalize__atoms(atoms) {
    const names = new _M0TPB5ArrayGsE([], 0);
    const powers = new _M0TPB5ArrayGlE([], 0);
    const _bind = atoms.len;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < _bind) {
        if (i < 0 || i >= atoms.len) {
          $panic();
        }
        const a = atoms.buf[i];
        let idx = -1;
        const _bind$2 = names.len;
        let _tmp$2 = 0;
        while (true) {
          const j = _tmp$2;
          if (j < _bind$2) {
            if (j < 0 || j >= names.len) {
              $panic();
            }
            if (names.buf[j] === a.name) {
              idx = j;
              break;
            }
            _tmp$2 = j + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        if (idx >= 0) {
          const _bind$3 = idx;
          const _bind$4 = idx;
          if (_bind$4 < 0 || _bind$4 >= powers.len) {
            $panic();
          }
          const _bind$5 = BigInt.asUintN(64, powers.buf[_bind$4] + BigInt.asUintN(64, BigInt(a.power)));
          if (_bind$3 < 0 || _bind$3 >= powers.len) {
            $panic();
          }
          powers.buf[_bind$3] = _bind$5;
        } else {
          _M0MPC15array5Array4pushGRPB5ArrayGdEE(names, a.name);
          _M0MPC15array5Array4pushGRPB5ArrayGdEE(powers, BigInt.asUintN(64, BigInt(a.power)));
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    const out = new _M0TPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core8UnitAtomE([], 0);
    const _bind$2 = names.len;
    let _tmp$2 = 0;
    while (true) {
      const i = _tmp$2;
      if (i < _bind$2) {
        if (i < 0 || i >= powers.len) {
          $panic();
        }
        const p = powers.buf[i];
        if (BigInt.asUintN(64, p) !== BigInt.asUintN(64, 0n)) {
          if (i < 0 || i >= names.len) {
            $panic();
          }
          _M0MPC15array5Array4pushGRPB5ArrayGdEE(out, new _M0TP410yangyiding15cairn_2dmeasure3src4core8UnitAtom(names.buf[i], Number(BigInt.asIntN(32, p)) | 0));
        }
        _tmp$2 = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return out;
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core14b__unit__label(atoms) {
    const s = _M0FP410yangyiding15cairn_2dmeasure3src4core13unit__display(atoms);
    return s === "" ? "无量纲" : s;
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core10m__convert(m, target) {
    const _bind = _M0FP410yangyiding15cairn_2dmeasure3src4core14unit__dim__key(m.unit);
    let src_key;
    if (_bind.$tag === 0) {
      const _Err = _bind;
      const _e = _Err._0;
      return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasuresE3Err(_e);
    } else {
      const _Ok = _bind;
      src_key = _Ok._0;
    }
    const _bind$2 = _M0FP410yangyiding15cairn_2dmeasure3src4core14unit__dim__key(target);
    let dst_key;
    if (_bind$2.$tag === 0) {
      const _Err = _bind$2;
      const _e = _Err._0;
      return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasuresE3Err(_e);
    } else {
      const _Ok = _bind$2;
      dst_key = _Ok._0;
    }
    if (!(src_key === dst_key)) {
      return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasuresE3Err(`量纲不一致:无法从 ${_M0FP410yangyiding15cairn_2dmeasure3src4core14b__unit__label(m.unit)} 换算到 ${_M0FP410yangyiding15cairn_2dmeasure3src4core14b__unit__label(target)}`);
    }
    const _bind$3 = _M0FP410yangyiding15cairn_2dmeasure3src4core12unit__factor(target);
    if (_bind$3.$tag === 0) {
      const _Err = _bind$3;
      const _e = _Err._0;
      return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasuresE3Err(_e);
    } else {
      const _Ok = _bind$3;
      const _f = _Ok._0;
      if (!(_f >= _M0FPB18double__min__value && _f <= _M0FPB18double__max__value) || !(_f > 0)) {
        return _M0FP410yangyiding15cairn_2dmeasure3src4core10m__convertN6constrS3720;
      }
    }
    return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasuresE2Ok(new _M0TP410yangyiding15cairn_2dmeasure3src4core7Measure(m.center_canonical, m.sigma_canonical, _M0FP410yangyiding15cairn_2dmeasure3src4core26b__fold__if__dimensionless(_M0FP410yangyiding15cairn_2dmeasure3src4core19b__normalize__atoms(target)), _M0MPB3Map4copyGsdE(m.sources)));
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core10m__display(m) {
    const us = _M0FP410yangyiding15cairn_2dmeasure3src4core13unit__display(m.unit);
    const _bind = _M0FP410yangyiding15cairn_2dmeasure3src4core12unit__factor(m.unit);
    if (_bind.$tag === 1) {
      const _Ok = _bind;
      const _f = _Ok._0;
      return _f > 0 && (_f >= _M0FPB18double__min__value && _f <= _M0FPB18double__max__value) ? { _0: m.center_canonical / _f, _1: m.sigma_canonical / _f, _2: us } : { _0: m.center_canonical, _1: m.sigma_canonical, _2: us };
    } else {
      return { _0: m.center_canonical, _1: m.sigma_canonical, _2: us };
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core13measure__make(center, sigma, atoms, source) {
    if (!(center >= _M0FPB18double__min__value && center <= _M0FPB18double__max__value)) {
      return _M0FP410yangyiding15cairn_2dmeasure3src4core13measure__makeN6constrS3743;
    }
    if (!(sigma >= _M0FPB18double__min__value && sigma <= _M0FPB18double__max__value)) {
      return _M0FP410yangyiding15cairn_2dmeasure3src4core13measure__makeN6constrS3744;
    }
    if (sigma < 0) {
      return _M0FP410yangyiding15cairn_2dmeasure3src4core13measure__makeN6constrS3745;
    }
    const _bind = _M0FP410yangyiding15cairn_2dmeasure3src4core12unit__factor(atoms);
    let factor;
    if (_bind.$tag === 0) {
      const _Err = _bind;
      const _e = _Err._0;
      return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasuresE3Err(_e);
    } else {
      const _Ok = _bind;
      factor = _Ok._0;
    }
    const _bind$2 = _M0FP410yangyiding15cairn_2dmeasure3src4core14unit__dim__key(atoms);
    if (_bind$2.$tag === 0) {
      const _Err = _bind$2;
      const _e = _Err._0;
      return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasuresE3Err(_e);
    }
    const center_canonical = center * factor;
    const sigma_canonical = sigma * factor;
    if (!(center_canonical >= _M0FPB18double__min__value && center_canonical <= _M0FPB18double__max__value)) {
      return _M0FP410yangyiding15cairn_2dmeasure3src4core13measure__makeN6constrS3746;
    }
    if (!(sigma_canonical >= _M0FPB18double__min__value && sigma_canonical <= _M0FPB18double__max__value)) {
      return _M0FP410yangyiding15cairn_2dmeasure3src4core13measure__makeN6constrS3747;
    }
    const _bind$3 = [];
    const src = _M0MPB3Map3MapGsdE(new _M0TPB9ArrayViewGUsdEE(_bind$3, 0, 0), undefined);
    if (sigma_canonical > 0) {
      _M0MPB3Map3setGsdE(src, source, sigma_canonical);
    }
    return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasuresE2Ok(new _M0TP410yangyiding15cairn_2dmeasure3src4core7Measure(center_canonical, sigma_canonical, _M0FP410yangyiding15cairn_2dmeasure3src4core26b__fold__if__dimensionless(_M0FP410yangyiding15cairn_2dmeasure3src4core19b__normalize__atoms(atoms)), src));
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core21cp__is__ascii__letter(cp) {
    return cp >= 65 && cp <= 90 || cp >= 97 && cp <= 122;
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core13cp__is__space(cp) {
    return cp === 32 || (cp === 9 || (cp === 10 || (cp === 13 || (cp === 11 || (cp === 12 || (cp === 160 || cp === 12288))))));
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core27cp__is__symbol__blacklisted(cp) {
    switch (cp) {
      case 177: {
        return true;
      }
      case 215: {
        return true;
      }
      case 247: {
        return true;
      }
      case 8211: {
        return true;
      }
      case 8212: {
        return true;
      }
      case 8216: {
        return true;
      }
      case 8217: {
        return true;
      }
      case 8220: {
        return true;
      }
      case 8221: {
        return true;
      }
      case 8230: {
        return true;
      }
      case 12289: {
        return true;
      }
      case 12290: {
        return true;
      }
      case 65281: {
        return true;
      }
      case 65288: {
        return true;
      }
      case 65289: {
        return true;
      }
      case 65290: {
        return true;
      }
      case 65291: {
        return true;
      }
      case 65292: {
        return true;
      }
      case 65293: {
        return true;
      }
      case 65295: {
        return true;
      }
      case 65306: {
        return true;
      }
      case 65307: {
        return true;
      }
      case 65309: {
        return true;
      }
      case 65311: {
        return true;
      }
      case 65374: {
        return true;
      }
      default: {
        return false;
      }
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core20cp__is__ident__start(cp) {
    return _M0FP410yangyiding15cairn_2dmeasure3src4core21cp__is__ascii__letter(cp) || cp >= 128 && (!_M0FP410yangyiding15cairn_2dmeasure3src4core27cp__is__symbol__blacklisted(cp) && !_M0FP410yangyiding15cairn_2dmeasure3src4core13cp__is__space(cp));
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core9lex__diag(cell, code, line, c1, c2, message, hint) {
    return new _M0TP410yangyiding15cairn_2dmeasure3src4core10Diagnostic(code, cell, line, c1, c2, message, hint);
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core19cp__is__ident__cont(cp) {
    return _M0FP410yangyiding15cairn_2dmeasure3src4core20cp__is__ident__start(cp) || (cp >= 48 && cp <= 57 || cp === 95);
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core13lex__unit__at(st, i) {
    if (i < 0 || i >= st.len) {
      return -1;
    } else {
      const _tmp = st.src;
      return i >>> 0 < _tmp.length ? _tmp.charCodeAt(i) : $oob();
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core13lex__peek__cp(st) {
    const u = _M0FP410yangyiding15cairn_2dmeasure3src4core13lex__unit__at(st, st.pos);
    if (u < 0) {
      return -1;
    }
    if (u >= 55296 && u <= 56319) {
      const v = _M0FP410yangyiding15cairn_2dmeasure3src4core13lex__unit__at(st, st.pos + 1 | 0);
      if (v >= 56320 && v <= 57343) {
        return (65536 + (u - 55296 << 10) | 0) + (v - 56320 | 0) | 0;
      }
    }
    return u;
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core13lex__next__cp(st) {
    const cp = _M0FP410yangyiding15cairn_2dmeasure3src4core13lex__peek__cp(st);
    if (cp >= 0) {
      st.pos = st.pos + (cp > 65535 ? 2 : 1) | 0;
      st.col = st.col + 1 | 0;
    }
    return cp;
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core10lex__ident(st, cell, tl, tc, gap) {
    const start = st.pos;
    while (true) {
      const cp = _M0FP410yangyiding15cairn_2dmeasure3src4core13lex__peek__cp(st);
      if (cp < 0) {
        break;
      }
      if (_M0FP410yangyiding15cairn_2dmeasure3src4core19cp__is__ident__cont(cp)) {
        _M0FP410yangyiding15cairn_2dmeasure3src4core13lex__next__cp(st);
      } else {
        break;
      }
      continue;
    }
    const _bind = st.src;
    const _bind$2 = st.pos;
    const _bind$3 = _bind.length;
    const _bind$4 = _M0MPC16string6String28unsafe__clamp__start__offset(_bind, 0, _bind$3, start);
    const _bind$5 = _M0MPC16string6String26unsafe__clamp__end__offset(_bind, 0, _bind$4, _bind$3, _bind$2);
    const text = _M0MPC16string10StringView9to__owned(new _M0TPC16string10StringView(_bind, _bind$4, _bind$5));
    let end = st.pos;
    while (true) {
      let _tmp;
      if (end > start) {
        const _tmp$2 = st.src;
        const _tmp$3 = end - 1 | 0;
        _tmp = (_tmp$3 >>> 0 < _tmp$2.length ? _tmp$2.charCodeAt(_tmp$3) : $oob()) === 95;
      } else {
        _tmp = false;
      }
      if (_tmp) {
        end = end - 1 | 0;
        continue;
      } else {
        break;
      }
    }
    const trail = st.pos - end | 0;
    if (trail === 0) {
      return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5TokenRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0TP410yangyiding15cairn_2dmeasure3src4core5Token(new _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok6TIdent(text, false), tl, tc, st.col, gap));
    } else {
      if (trail === 1) {
        const _bind$6 = st.src;
        const _bind$7 = end;
        const _bind$8 = _bind$6.length;
        const _bind$9 = _M0MPC16string6String28unsafe__clamp__start__offset(_bind$6, 0, _bind$8, start);
        const _bind$10 = _M0MPC16string6String26unsafe__clamp__end__offset(_bind$6, 0, _bind$9, _bind$8, _bind$7);
        return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5TokenRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0TP410yangyiding15cairn_2dmeasure3src4core5Token(new _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok6TIdent(_M0MPC16string10StringView9to__owned(new _M0TPC16string10StringView(_bind$6, _bind$9, _bind$10)), true), tl, tc, st.col, gap));
      } else {
        return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5TokenRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9lex__diag(cell, "syntax", tl, tc, st.col, "形参标记只能有一个尾随下划线:x__ 非法,试试 x_", ""));
      }
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core7scale10(m, e) {
    let v = m;
    let k = e;
    while (true) {
      if (k >= 22) {
        v = v * 1e+022;
        k = k - 22 | 0;
        continue;
      } else {
        break;
      }
    }
    while (true) {
      if (k <= -22) {
        v = v / 1e+022;
        k = k + 22 | 0;
        continue;
      } else {
        break;
      }
    }
    if (k >= 0) {
      const _tmp = v;
      const _bind = k;
      if (_bind < 0 || _bind >= _M0FP410yangyiding15cairn_2dmeasure3src4core11tens__power.len) {
        $panic();
      }
      return _tmp * _M0FP410yangyiding15cairn_2dmeasure3src4core11tens__power.buf[_bind];
    } else {
      const _tmp = v;
      const _bind = 0 - k | 0;
      if (_bind < 0 || _bind >= _M0FP410yangyiding15cairn_2dmeasure3src4core11tens__power.len) {
        $panic();
      }
      return _tmp / _M0FP410yangyiding15cairn_2dmeasure3src4core11tens__power.buf[_bind];
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core11lex__number(st, cell) {
    const start = st.pos;
    let mant_i = 0n;
    let mant_d = 0;
    let ndig = 0;
    let int_ovf = false;
    while (true) {
      const cp = _M0FP410yangyiding15cairn_2dmeasure3src4core13lex__peek__cp(st);
      if (!(cp >= 48 && cp <= 57)) {
        break;
      }
      const d = BigInt.asUintN(64, BigInt(cp - 48 | 0));
      ndig = ndig + 1 | 0;
      if (!int_ovf) {
        const _tmp = mant_i;
        const _tmp$2 = BigInt.asUintN(64, 9223372036854775807n - d);
        if (10n === 0n) {
          $panic();
        }
        if (BigInt.asIntN(64, _tmp) > BigInt.asIntN(64, BigInt.asUintN(64, BigInt.asIntN(64, _tmp$2) / BigInt.asIntN(64, 10n)))) {
          int_ovf = true;
        } else {
          mant_i = BigInt.asUintN(64, BigInt.asUintN(64, mant_i * 10n) + d);
        }
      }
      mant_d = mant_d * 10 + $f64_convert_i64(BigInt.asIntN(64, d));
      _M0FP410yangyiding15cairn_2dmeasure3src4core13lex__next__cp(st);
      continue;
    }
    let has_frac = false;
    let frac_len = 0;
    if (_M0FP410yangyiding15cairn_2dmeasure3src4core13lex__peek__cp(st) === 46) {
      const nxt = _M0FP410yangyiding15cairn_2dmeasure3src4core13lex__unit__at(st, st.pos + 1 | 0);
      if (nxt === 46) {
      } else {
        if (nxt >= 48 && nxt <= 57) {
          has_frac = true;
          st.pos = st.pos + 1 | 0;
          st.col = st.col + 1 | 0;
          while (true) {
            const cp = _M0FP410yangyiding15cairn_2dmeasure3src4core13lex__peek__cp(st);
            if (!(cp >= 48 && cp <= 57)) {
              break;
            }
            const d = BigInt.asUintN(64, BigInt(cp - 48 | 0));
            ndig = ndig + 1 | 0;
            frac_len = frac_len + 1 | 0;
            if (!int_ovf) {
              const _tmp = mant_i;
              const _tmp$2 = BigInt.asUintN(64, 9223372036854775807n - d);
              if (10n === 0n) {
                $panic();
              }
              if (BigInt.asIntN(64, _tmp) > BigInt.asIntN(64, BigInt.asUintN(64, BigInt.asIntN(64, _tmp$2) / BigInt.asIntN(64, 10n)))) {
                int_ovf = true;
              } else {
                mant_i = BigInt.asUintN(64, BigInt.asUintN(64, mant_i * 10n) + d);
              }
            }
            mant_d = mant_d * 10 + $f64_convert_i64(BigInt.asIntN(64, d));
            _M0FP410yangyiding15cairn_2dmeasure3src4core13lex__next__cp(st);
            continue;
          }
        } else {
          return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core3TokRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9lex__diag(cell, "syntax", st.line, st.col, st.col + 1 | 0, "小数点后需要数字", ""));
        }
      }
    }
    let exp_val = 0;
    let has_exp = false;
    const ecp = _M0FP410yangyiding15cairn_2dmeasure3src4core13lex__peek__cp(st);
    if (ecp === 101 || ecp === 69) {
      let k = 1;
      let sign = 1;
      const u1 = _M0FP410yangyiding15cairn_2dmeasure3src4core13lex__unit__at(st, st.pos + 1 | 0);
      if (u1 === 43 || u1 === 45) {
        k = 2;
        if (u1 === 45) {
          sign = -1;
        }
      }
      const d1 = _M0FP410yangyiding15cairn_2dmeasure3src4core13lex__unit__at(st, st.pos + k | 0);
      if (d1 >= 48 && d1 <= 57) {
        has_exp = true;
        st.pos = st.pos + k | 0;
        st.col = st.col + k | 0;
        let ev = 0;
        while (true) {
          const cp = _M0FP410yangyiding15cairn_2dmeasure3src4core13lex__peek__cp(st);
          if (!(cp >= 48 && cp <= 57)) {
            break;
          }
          if (ev < 1000000) {
            ev = (Math.imul(ev, 10) | 0) + (cp - 48 | 0) | 0;
          }
          _M0FP410yangyiding15cairn_2dmeasure3src4core13lex__next__cp(st);
          continue;
        }
        exp_val = Math.imul(sign, ev) | 0;
      } else {
        return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core3TokRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9lex__diag(cell, "syntax", st.line, st.col, st.col + 1 | 0, "指数不完整,如 1.0e3、1.2e-3", ""));
      }
    }
    const _bind = st.src;
    const _bind$2 = st.pos;
    const _bind$3 = _bind.length;
    const _bind$4 = _M0MPC16string6String28unsafe__clamp__start__offset(_bind, 0, _bind$3, start);
    const _bind$5 = _M0MPC16string6String26unsafe__clamp__end__offset(_bind, 0, _bind$4, _bind$3, _bind$2);
    const text = _M0MPC16string10StringView9to__owned(new _M0TPC16string10StringView(_bind, _bind$4, _bind$5));
    if (!has_frac && !has_exp) {
      if (int_ovf) {
        return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core3TokRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9lex__diag(cell, "domain", st.line, st.col - text.length | 0, st.col, "整数字面量超出 64 位整数范围", ""));
      }
      return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core3TokRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok4TInt(mant_i, text));
    }
    const m = ndig <= 15 && !int_ovf ? $f64_convert_i64(BigInt.asIntN(64, mant_i)) : mant_d;
    const v = _M0FP410yangyiding15cairn_2dmeasure3src4core7scale10(m, exp_val - frac_len | 0);
    if (v !== v || (v > _M0FPB18double__max__value || v < _M0FPB18double__min__value)) {
      return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core3TokRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9lex__diag(cell, "domain", st.line, st.col - text.length | 0, st.col, "实数字面量超出范围", ""));
    }
    return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core3TokRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok5TReal(v, text));
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core11lex__source(cell, src) {
    const st = new _M0TP410yangyiding15cairn_2dmeasure3src4core5LexSt(src, src.length, 0, 1, 1);
    const toks = new _M0TPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core5TokenE([], 0);
    while (true) {
      let gap = false;
      while (true) {
        const cp = _M0FP410yangyiding15cairn_2dmeasure3src4core13lex__peek__cp(st);
        if (cp < 0) {
          break;
        }
        if (_M0FP410yangyiding15cairn_2dmeasure3src4core13cp__is__space(cp)) {
          if (cp === 10) {
            st.pos = st.pos + 1 | 0;
            st.line = st.line + 1 | 0;
            st.col = 1;
          } else {
            _M0FP410yangyiding15cairn_2dmeasure3src4core13lex__next__cp(st);
          }
          gap = true;
          continue;
        }
        if (cp === 35) {
          gap = true;
          while (true) {
            const u = _M0FP410yangyiding15cairn_2dmeasure3src4core13lex__unit__at(st, st.pos);
            if (u < 0 || u === 10) {
              break;
            }
            st.pos = st.pos + 1 | 0;
            continue;
          }
          continue;
        }
        break;
      }
      const tl = st.line;
      const tc = st.col;
      const cp = _M0FP410yangyiding15cairn_2dmeasure3src4core13lex__peek__cp(st);
      if (cp < 0) {
        _M0MPC15array5Array4pushGRPB5ArrayGdEE(toks, new _M0TP410yangyiding15cairn_2dmeasure3src4core5Token(_M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok4TEof__, tl, tc, tc, gap));
        break;
      }
      if (cp >= 48 && cp <= 57) {
        const _bind = _M0FP410yangyiding15cairn_2dmeasure3src4core11lex__number(st, cell);
        if (_bind.$tag === 0) {
          const _Err = _bind;
          const _d = _Err._0;
          return new _M0DTPB6ResultGRPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core5TokenERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
        } else {
          const _Ok = _bind;
          const _tk = _Ok._0;
          _M0MPC15array5Array4pushGRPB5ArrayGdEE(toks, new _M0TP410yangyiding15cairn_2dmeasure3src4core5Token(_tk, tl, tc, st.col, gap));
        }
        continue;
      }
      if (_M0FP410yangyiding15cairn_2dmeasure3src4core20cp__is__ident__start(cp)) {
        const _bind = _M0FP410yangyiding15cairn_2dmeasure3src4core10lex__ident(st, cell, tl, tc, gap);
        if (_bind.$tag === 0) {
          const _Err = _bind;
          const _d = _Err._0;
          return new _M0DTPB6ResultGRPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core5TokenERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
        } else {
          const _Ok = _bind;
          const _tk = _Ok._0;
          _M0MPC15array5Array4pushGRPB5ArrayGdEE(toks, _tk);
        }
        continue;
      }
      switch (cp) {
        case 43: {
          if (_M0FP410yangyiding15cairn_2dmeasure3src4core13lex__unit__at(st, st.pos + 1 | 0) === 47 && _M0FP410yangyiding15cairn_2dmeasure3src4core13lex__unit__at(st, st.pos + 2 | 0) === 45) {
            st.pos = st.pos + 3 | 0;
            st.col = st.col + 3 | 0;
            _M0MPC15array5Array4pushGRPB5ArrayGdEE(toks, new _M0TP410yangyiding15cairn_2dmeasure3src4core5Token(_M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok3TPm__, tl, tc, st.col, gap));
          } else {
            st.pos = st.pos + 1 | 0;
            st.col = st.col + 1 | 0;
            _M0MPC15array5Array4pushGRPB5ArrayGdEE(toks, new _M0TP410yangyiding15cairn_2dmeasure3src4core5Token(_M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok5TPlus__, tl, tc, st.col, gap));
          }
          break;
        }
        case 45: {
          st.pos = st.pos + 1 | 0;
          st.col = st.col + 1 | 0;
          _M0MPC15array5Array4pushGRPB5ArrayGdEE(toks, new _M0TP410yangyiding15cairn_2dmeasure3src4core5Token(_M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok6TMinus__, tl, tc, st.col, gap));
          break;
        }
        case 42: {
          st.pos = st.pos + 1 | 0;
          st.col = st.col + 1 | 0;
          _M0MPC15array5Array4pushGRPB5ArrayGdEE(toks, new _M0TP410yangyiding15cairn_2dmeasure3src4core5Token(_M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok5TStar__, tl, tc, st.col, gap));
          break;
        }
        case 47: {
          st.pos = st.pos + 1 | 0;
          st.col = st.col + 1 | 0;
          _M0MPC15array5Array4pushGRPB5ArrayGdEE(toks, new _M0TP410yangyiding15cairn_2dmeasure3src4core5Token(_M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok6TSlash__, tl, tc, st.col, gap));
          break;
        }
        case 94: {
          st.pos = st.pos + 1 | 0;
          st.col = st.col + 1 | 0;
          _M0MPC15array5Array4pushGRPB5ArrayGdEE(toks, new _M0TP410yangyiding15cairn_2dmeasure3src4core5Token(_M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok6TCaret__, tl, tc, st.col, gap));
          break;
        }
        case 40: {
          st.pos = st.pos + 1 | 0;
          st.col = st.col + 1 | 0;
          _M0MPC15array5Array4pushGRPB5ArrayGdEE(toks, new _M0TP410yangyiding15cairn_2dmeasure3src4core5Token(_M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok5TLPar__, tl, tc, st.col, gap));
          break;
        }
        case 41: {
          st.pos = st.pos + 1 | 0;
          st.col = st.col + 1 | 0;
          _M0MPC15array5Array4pushGRPB5ArrayGdEE(toks, new _M0TP410yangyiding15cairn_2dmeasure3src4core5Token(_M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok5TRPar__, tl, tc, st.col, gap));
          break;
        }
        case 91: {
          st.pos = st.pos + 1 | 0;
          st.col = st.col + 1 | 0;
          _M0MPC15array5Array4pushGRPB5ArrayGdEE(toks, new _M0TP410yangyiding15cairn_2dmeasure3src4core5Token(_M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok5TLBrk__, tl, tc, st.col, gap));
          break;
        }
        case 93: {
          st.pos = st.pos + 1 | 0;
          st.col = st.col + 1 | 0;
          _M0MPC15array5Array4pushGRPB5ArrayGdEE(toks, new _M0TP410yangyiding15cairn_2dmeasure3src4core5Token(_M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok5TRBrk__, tl, tc, st.col, gap));
          break;
        }
        case 44: {
          st.pos = st.pos + 1 | 0;
          st.col = st.col + 1 | 0;
          _M0MPC15array5Array4pushGRPB5ArrayGdEE(toks, new _M0TP410yangyiding15cairn_2dmeasure3src4core5Token(_M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok6TComma__, tl, tc, st.col, gap));
          break;
        }
        case 46: {
          if (_M0FP410yangyiding15cairn_2dmeasure3src4core13lex__unit__at(st, st.pos + 1 | 0) === 46) {
            st.pos = st.pos + 2 | 0;
            st.col = st.col + 2 | 0;
            _M0MPC15array5Array4pushGRPB5ArrayGdEE(toks, new _M0TP410yangyiding15cairn_2dmeasure3src4core5Token(_M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok7TDotDot__, tl, tc, st.col, gap));
          } else {
            return new _M0DTPB6ResultGRPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core5TokenERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9lex__diag(cell, "syntax", tl, tc, tc + 1 | 0, "意外的符号 .(范围写作 起..终..步)", ""));
          }
          break;
        }
        case 61: {
          if (_M0FP410yangyiding15cairn_2dmeasure3src4core13lex__unit__at(st, st.pos + 1 | 0) === 61) {
            st.pos = st.pos + 2 | 0;
            st.col = st.col + 2 | 0;
            _M0MPC15array5Array4pushGRPB5ArrayGdEE(toks, new _M0TP410yangyiding15cairn_2dmeasure3src4core5Token(_M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok5TEqEq__, tl, tc, st.col, gap));
          } else {
            st.pos = st.pos + 1 | 0;
            st.col = st.col + 1 | 0;
            _M0MPC15array5Array4pushGRPB5ArrayGdEE(toks, new _M0TP410yangyiding15cairn_2dmeasure3src4core5Token(_M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok3TEq__, tl, tc, st.col, gap));
          }
          break;
        }
        case 58: {
          if (_M0FP410yangyiding15cairn_2dmeasure3src4core13lex__unit__at(st, st.pos + 1 | 0) === 61) {
            st.pos = st.pos + 2 | 0;
            st.col = st.col + 2 | 0;
            _M0MPC15array5Array4pushGRPB5ArrayGdEE(toks, new _M0TP410yangyiding15cairn_2dmeasure3src4core5Token(_M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok8TColonEq__, tl, tc, st.col, gap));
          } else {
            return new _M0DTPB6ResultGRPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core5TokenERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9lex__diag(cell, "syntax", tl, tc, tc + 1 | 0, "单独的 : 无效,定义要写 :=", ""));
          }
          break;
        }
        case 177: {
          st.pos = st.pos + 1 | 0;
          st.col = st.col + 1 | 0;
          _M0MPC15array5Array4pushGRPB5ArrayGdEE(toks, new _M0TP410yangyiding15cairn_2dmeasure3src4core5Token(_M0DTP410yangyiding15cairn_2dmeasure3src4core3Tok3TPm__, tl, tc, st.col, gap));
          break;
        }
        case 95: {
          return new _M0DTPB6ResultGRPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core5TokenERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9lex__diag(cell, "syntax", tl, tc, tc + 1 | 0, "下划线不能作为名称开头;形参要写成 name_", ""));
        }
        default: {
          const w = cp > 65535 ? 2 : 1;
          const _bind = st.src;
          const _bind$2 = st.pos;
          const _bind$3 = st.pos + w | 0;
          const _bind$4 = _bind.length;
          const _bind$5 = _M0MPC16string6String28unsafe__clamp__start__offset(_bind, 0, _bind$4, _bind$2);
          const _bind$6 = _M0MPC16string6String26unsafe__clamp__end__offset(_bind, 0, _bind$5, _bind$4, _bind$3);
          const shown = new _M0TPC16string10StringView(_bind, _bind$5, _bind$6);
          const _tmp = tc + w | 0;
          const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
          const _p = "非法字符:";
          _string_builder.val = `${_string_builder.val}${_p}`;
          _M0MPB13StringBuilder13write__objectGRPC16string10StringViewE(_string_builder, shown);
          return new _M0DTPB6ResultGRPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core5TokenERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9lex__diag(cell, "syntax", tl, tc, _tmp, _string_builder.val, ""));
        }
      }
      continue;
    }
    return new _M0DTPB6ResultGRPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core5TokenERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(toks);
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core7p__peek(p) {
    const _bind = p.toks;
    const _bind$2 = p.pos;
    if (_bind$2 < 0 || _bind$2 >= _bind.len) {
      $panic();
    }
    return _bind.buf[_bind$2];
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core12merge__atoms(atoms) {
    const out = new _M0TPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core8UnitAtomE([], 0);
    const _bind = atoms.len;
    const _bind$2 = atoms.buf;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind) {
        const a = _bind$2[_];
        let found = false;
        const _bind$3 = out.len;
        let _tmp$2 = 0;
        while (true) {
          const i = _tmp$2;
          if (i < _bind$3) {
            if (i < 0 || i >= out.len) {
              $panic();
            }
            if (out.buf[i].name === a.name) {
              const _tmp$3 = a.name;
              if (i < 0 || i >= out.len) {
                $panic();
              }
              const _bind$4 = new _M0TP410yangyiding15cairn_2dmeasure3src4core8UnitAtom(_tmp$3, out.buf[i].power + a.power | 0);
              if (i < 0 || i >= out.len) {
                $panic();
              }
              out.buf[i] = _bind$4;
              found = true;
              break;
            }
            _tmp$2 = i + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        if (!found) {
          _M0MPC15array5Array4pushGRPB5ArrayGdEE(out, new _M0TP410yangyiding15cairn_2dmeasure3src4core8UnitAtom(a.name, a.power));
        }
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    const res = new _M0TPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core8UnitAtomE([], 0);
    const _bind$3 = out.len;
    const _bind$4 = out.buf;
    let _tmp$2 = 0;
    while (true) {
      const _ = _tmp$2;
      if (_ < _bind$3) {
        const a = _bind$4[_];
        if (a.power !== 0) {
          _M0MPC15array5Array4pushGRPB5ArrayGdEE(res, a);
        }
        _tmp$2 = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return res;
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core7p__next(p) {
    const _bind = p.toks;
    const _bind$2 = p.pos;
    if (_bind$2 < 0 || _bind$2 >= _bind.len) {
      $panic();
    }
    const t = _bind.buf[_bind$2];
    if ((p.pos + 1 | 0) < p.toks.len) {
      p.pos = p.pos + 1 | 0;
    }
    return t;
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core8p__peek2(p) {
    const n = p.toks.len;
    const _bind = p.toks;
    const _bind$2 = (p.pos + 1 | 0) < n ? p.pos + 1 | 0 : n - 1 | 0;
    if (_bind$2 < 0 || _bind$2 >= _bind.len) {
      $panic();
    }
    return _bind.buf[_bind$2];
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core7p__diag(p, code, line, c1, c2, message, hint) {
    return new _M0TP410yangyiding15cairn_2dmeasure3src4core10Diagnostic(code, p.cell, line, c1, c2, message, hint);
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core12p__diag__tok(p, code, t, message, hint) {
    return _M0FP410yangyiding15cairn_2dmeasure3src4core7p__diag(p, code, t.line, t.col_start, t.col_end, message, hint);
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core23parse__unit__power__opt(p) {
    const t = _M0FP410yangyiding15cairn_2dmeasure3src4core7p__peek(p);
    const _bind = t.tok;
    let _tmp;
    if (_bind.$tag === 7) {
      _tmp = true;
    } else {
      _tmp = false;
    }
    if (!_tmp) {
      return _M0FP410yangyiding15cairn_2dmeasure3src4core23parse__unit__power__optN6constrS3922;
    }
    if (t.gap) {
      return new _M0DTPB6ResultGiRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core12p__diag__tok(p, "syntax", t, "单位内部不能有空格", ""));
    }
    _M0FP410yangyiding15cairn_2dmeasure3src4core7p__next(p);
    const st = _M0FP410yangyiding15cairn_2dmeasure3src4core7p__peek(p);
    let sign = 1;
    _L: {
      _L$2: {
        const _bind$2 = st.tok;
        if (_bind$2.$tag === 4) {
          break _L$2;
        } else {
          const _bind$3 = st.tok;
          if (_bind$3.$tag === 3) {
            break _L$2;
          }
        }
        break _L;
      }
      if (st.gap) {
        return new _M0DTPB6ResultGiRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core12p__diag__tok(p, "syntax", st, "单位内部不能有空格", ""));
      }
      const _bind$2 = st.tok;
      if (_bind$2.$tag === 4) {
        sign = -1;
      }
      _M0FP410yangyiding15cairn_2dmeasure3src4core7p__next(p);
    }
    const nt = _M0FP410yangyiding15cairn_2dmeasure3src4core7p__peek(p);
    const _bind$2 = nt.tok;
    if (_bind$2.$tag === 0) {
      const _TInt = _bind$2;
      const _v = _TInt._0;
      if (nt.gap) {
        return new _M0DTPB6ResultGiRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core12p__diag__tok(p, "syntax", nt, "单位内部不能有空格", ""));
      }
      _M0FP410yangyiding15cairn_2dmeasure3src4core7p__next(p);
      const absv = BigInt.asIntN(64, _v) < BigInt.asIntN(64, 0n) ? BigInt.asUintN(64, -_v) : _v;
      if (BigInt.asIntN(64, absv) > BigInt.asIntN(64, 1000000n)) {
        return new _M0DTPB6ResultGiRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core12p__diag__tok(p, "domain", nt, "单位的指数过大", ""));
      }
      return new _M0DTPB6ResultGiRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(Math.imul(sign, Number(BigInt.asIntN(32, _v)) | 0) | 0);
    } else {
      return new _M0DTPB6ResultGiRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core12p__diag__tok(p, "syntax", t, "^ 后需要整数指数,如 cm^3", ""));
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core17parse__unit__tail(p, first_name, first_tok) {
    _M0FP410yangyiding15cairn_2dmeasure3src4core7p__next(p);
    const _bind = _M0FP410yangyiding15cairn_2dmeasure3src4core23parse__unit__power__opt(p);
    if (_bind.$tag === 0) {
      const _Err = _bind;
      const _d = _Err._0;
      return new _M0DTPB6ResultGRPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core8UnitAtomERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
    } else {
      const _Ok = _bind;
      const _pw = _Ok._0;
      const atoms = new _M0TPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core8UnitAtomE([new _M0TP410yangyiding15cairn_2dmeasure3src4core8UnitAtom(first_name, _pw)], 1);
      let done = false;
      while (true) {
        if (!done) {
          const t = _M0FP410yangyiding15cairn_2dmeasure3src4core7p__peek(p);
          const _bind$2 = t.tok;
          let is_op;
          if (_bind$2.$tag === 5) {
            is_op = true;
          } else {
            const _bind$3 = t.tok;
            if (_bind$3.$tag === 6) {
              is_op = true;
            } else {
              is_op = false;
            }
          }
          if (!is_op || t.gap) {
            done = true;
          } else {
            const t2 = _M0FP410yangyiding15cairn_2dmeasure3src4core8p__peek2(p);
            const _bind$3 = t2.tok;
            if (_bind$3.$tag === 2) {
              const _TIdent = _bind$3;
              const _un = _TIdent._0;
              const _um = _TIdent._1;
              if (_um || (t2.gap || !_M0FP410yangyiding15cairn_2dmeasure3src4core15is__known__unit(_un))) {
                done = true;
              } else {
                const _bind$4 = t.tok;
                let neg;
                if (_bind$4.$tag === 6) {
                  neg = true;
                } else {
                  neg = false;
                }
                _M0FP410yangyiding15cairn_2dmeasure3src4core7p__next(p);
                _M0FP410yangyiding15cairn_2dmeasure3src4core7p__next(p);
                const _bind$5 = _M0FP410yangyiding15cairn_2dmeasure3src4core23parse__unit__power__opt(p);
                if (_bind$5.$tag === 0) {
                  const _Err = _bind$5;
                  const _d = _Err._0;
                  return new _M0DTPB6ResultGRPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core8UnitAtomERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
                } else {
                  const _Ok$2 = _bind$5;
                  const _pw$2 = _Ok$2._0;
                  const signed = neg ? 0 - _pw$2 | 0 : _pw$2;
                  _M0MPC15array5Array4pushGRPB5ArrayGdEE(atoms, new _M0TP410yangyiding15cairn_2dmeasure3src4core8UnitAtom(_un, signed));
                }
              }
            } else {
              done = true;
            }
          }
          continue;
        } else {
          break;
        }
      }
      return new _M0DTPB6ResultGRPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core8UnitAtomERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(_M0FP410yangyiding15cairn_2dmeasure3src4core12merge__atoms(atoms));
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core9join__str(arr, sep) {
    const b = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    const _bind = arr.len;
    const _bind$2 = arr.buf;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < _bind) {
        const s = _bind$2[i];
        if (i > 0) {
          b.val = `${b.val}${sep}`;
        }
        b.val = `${b.val}${s}`;
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return b.val;
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core18unknown__unit__msg(name) {
    const cands = _M0FP410yangyiding15cairn_2dmeasure3src4core14nearest__units(name);
    if (cands.len > 0) {
      const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
      const _p = "未知的单位 ";
      _string_builder.val = `${_string_builder.val}${_p}`;
      _M0MPB13StringBuilder13write__objectGsE(_string_builder, name);
      const _p$2 = ",最近的候选:";
      _string_builder.val = `${_string_builder.val}${_p$2}`;
      _M0MPB13StringBuilder13write__objectGsE(_string_builder, _M0FP410yangyiding15cairn_2dmeasure3src4core9join__str(cands, "、"));
      return _string_builder.val;
    } else {
      const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
      const _p = "未知的单位 ";
      _string_builder.val = `${_string_builder.val}${_p}`;
      _M0MPB13StringBuilder13write__objectGsE(_string_builder, name);
      return _string_builder.val;
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core18parse__unit__atoms(text) {
    const _bind = _M0FP410yangyiding15cairn_2dmeasure3src4core11lex__source("-", text);
    if (_bind.$tag === 0) {
      const _Err = _bind;
      const _d = _Err._0;
      return new _M0DTPB6ResultGRPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core8UnitAtomEsE3Err(_d.message);
    } else {
      const _Ok = _bind;
      const _toks = _Ok._0;
      const p = new _M0TP410yangyiding15cairn_2dmeasure3src4core3PSt(_toks, 0, "-", 0);
      const _bind$2 = _M0FP410yangyiding15cairn_2dmeasure3src4core7p__peek(p).tok;
      if (_bind$2.$tag === 18) {
        return new _M0DTPB6ResultGRPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core8UnitAtomEsE2Ok(new _M0TPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core8UnitAtomE([], 0));
      }
      const _bind$3 = _M0FP410yangyiding15cairn_2dmeasure3src4core7p__peek(p).tok;
      if (_bind$3.$tag === 2) {
        const _TIdent = _bind$3;
        const _n = _TIdent._0;
        const _m = _TIdent._1;
        if (_m) {
          return _M0FP410yangyiding15cairn_2dmeasure3src4core18parse__unit__atomsN6constrS3977;
        }
        if (!_M0FP410yangyiding15cairn_2dmeasure3src4core15is__known__unit(_n)) {
          return new _M0DTPB6ResultGRPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core8UnitAtomEsE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core18unknown__unit__msg(_n));
        }
        const _bind$4 = _M0FP410yangyiding15cairn_2dmeasure3src4core17parse__unit__tail(p, _n, _M0FP410yangyiding15cairn_2dmeasure3src4core7p__peek(p));
        if (_bind$4.$tag === 0) {
          const _Err = _bind$4;
          const _d = _Err._0;
          return new _M0DTPB6ResultGRPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core8UnitAtomEsE3Err(_d.message);
        } else {
          const _Ok$2 = _bind$4;
          const _atoms = _Ok$2._0;
          const t = _M0FP410yangyiding15cairn_2dmeasure3src4core7p__peek(p);
          const _bind$5 = t.tok;
          if (_bind$5.$tag === 18) {
            return new _M0DTPB6ResultGRPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core8UnitAtomEsE2Ok(_atoms);
          } else {
            return _M0FP410yangyiding15cairn_2dmeasure3src4core18parse__unit__atomsN6constrS3978;
          }
        }
      } else {
        return _M0FP410yangyiding15cairn_2dmeasure3src4core18parse__unit__atomsN6constrS3979;
      }
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core18parse__unit__field(text) {
    const _p = _M0MPC16string6String4trim(text, undefined);
    if ((_p.end - _p.start | 0) === 0) {
      return new _M0DTPB6ResultGRPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core8UnitAtomEsE2Ok(new _M0TPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core8UnitAtomE([], 0));
    } else {
      return _M0FP410yangyiding15cairn_2dmeasure3src4core18parse__unit__atoms(text);
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core17unit__error__code(msg) {
    return _M0MPC16string6String8contains(msg, _M0FP410yangyiding15cairn_2dmeasure3src4core17unit__error__codeN6recordS4000) || _M0MPC16string6String8contains(msg, _M0FP410yangyiding15cairn_2dmeasure3src4core17unit__error__codeN6recordS4001) ? "undefined" : _M0MPC16string6String8contains(msg, _M0FP410yangyiding15cairn_2dmeasure3src4core17unit__error__codeN6recordS4002) ? "dimension" : "syntax";
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core15handle__convert(req) {
    const _bind = _M0FP410yangyiding15cairn_2dmeasure3src4core15language__error(req, false);
    if (_bind === undefined) {
      const _bind$2 = _M0MPB3Map3getGsRPC14json4JsonE(req, "measure");
      let mm;
      if (_bind$2 === undefined) {
        return _M0FP410yangyiding15cairn_2dmeasure3src4core14convert__error("file", "convert 请求缺少字段 measure", "示例:{\"op\":\"convert\",\"measure\":{\"value\":2,\"uncertainty\":0.03,\"unit\":\"cm\"},\"target\":\"mm\"}");
      } else {
        const _Some = _bind$2;
        const _x = _Some;
        if (_x.$tag === 6) {
          const _Object = _x;
          mm = _Object._0;
        } else {
          return _M0FP410yangyiding15cairn_2dmeasure3src4core14convert__error("file", "字段 measure 必须是对象 {value,uncertainty,unit}", "示例:{\"op\":\"convert\",\"measure\":{\"value\":2,\"uncertainty\":0.03,\"unit\":\"cm\"},\"target\":\"mm\"}");
        }
      }
      let value;
      _L: {
        _L$2: {
          const _bind$3 = _M0MPB3Map3getGsRPC14json4JsonE(mm, "value");
          if (_bind$3 === undefined) {
            break _L$2;
          } else {
            const _Some = _bind$3;
            const _x = _Some;
            if (_x.$tag === 3) {
              const _Number = _x;
              value = _Number._0;
            } else {
              break _L$2;
            }
          }
          break _L;
        }
        return _M0FP410yangyiding15cairn_2dmeasure3src4core14convert__error("file", "measure.value 必须是 JSON 数字", "示例:{\"value\":2,\"uncertainty\":0.03,\"unit\":\"cm\"}");
      }
      const _bind$3 = _M0MPB3Map3getGsRPC14json4JsonE(mm, "uncertainty");
      let uncertainty;
      if (_bind$3 === undefined) {
        uncertainty = 0;
      } else {
        const _Some = _bind$3;
        const _x = _Some;
        if (_x.$tag === 3) {
          const _Number = _x;
          uncertainty = _Number._0;
        } else {
          return _M0FP410yangyiding15cairn_2dmeasure3src4core14convert__error("file", "measure.uncertainty 必须是 JSON 数字", "省略 uncertainty 视作 0");
        }
      }
      if (uncertainty < 0) {
        return _M0FP410yangyiding15cairn_2dmeasure3src4core14convert__error("domain", "不确定度不能为负", "uncertainty 应为非负数值");
      }
      let unit;
      _L$2: {
        _L$3: {
          const _bind$4 = _M0MPB3Map3getGsRPC14json4JsonE(mm, "unit");
          if (_bind$4 === undefined) {
            break _L$3;
          } else {
            const _Some = _bind$4;
            const _x = _Some;
            if (_x.$tag === 4) {
              const _String = _x;
              unit = _String._0;
            } else {
              break _L$3;
            }
          }
          break _L$2;
        }
        return _M0FP410yangyiding15cairn_2dmeasure3src4core14convert__error("file", "measure.unit 必须是字符串", "示例:\"cm\"、\"g/cm^3\"");
      }
      let target;
      _L$3: {
        _L$4: {
          const _bind$4 = _M0MPB3Map3getGsRPC14json4JsonE(req, "target");
          if (_bind$4 === undefined) {
            break _L$4;
          } else {
            const _Some = _bind$4;
            const _x = _Some;
            if (_x.$tag === 4) {
              const _String = _x;
              target = _String._0;
            } else {
              break _L$4;
            }
          }
          break _L$3;
        }
        return _M0FP410yangyiding15cairn_2dmeasure3src4core14convert__error("file", "convert 请求缺少字符串字段 target", "示例:\"mm^3\"、\"g/cm^3\"");
      }
      const _bind$4 = _M0FP410yangyiding15cairn_2dmeasure3src4core18parse__unit__field(unit);
      let src_atoms;
      if (_bind$4.$tag === 1) {
        const _Ok = _bind$4;
        src_atoms = _Ok._0;
      } else {
        const _Err = _bind$4;
        const _msg = _Err._0;
        return _M0FP410yangyiding15cairn_2dmeasure3src4core14convert__error(_M0FP410yangyiding15cairn_2dmeasure3src4core17unit__error__code(_msg), _msg, "源单位无法解析");
      }
      const _bind$5 = _M0FP410yangyiding15cairn_2dmeasure3src4core18parse__unit__field(target);
      let tgt_atoms;
      if (_bind$5.$tag === 1) {
        const _Ok = _bind$5;
        tgt_atoms = _Ok._0;
      } else {
        const _Err = _bind$5;
        const _msg = _Err._0;
        return _M0FP410yangyiding15cairn_2dmeasure3src4core14convert__error(_M0FP410yangyiding15cairn_2dmeasure3src4core17unit__error__code(_msg), _msg, "目标单位无法解析");
      }
      const _bind$6 = _M0FP410yangyiding15cairn_2dmeasure3src4core13measure__make(value, uncertainty, src_atoms, "convert");
      let m;
      if (_bind$6.$tag === 1) {
        const _Ok = _bind$6;
        m = _Ok._0;
      } else {
        const _Err = _bind$6;
        const _msg = _Err._0;
        return _M0FP410yangyiding15cairn_2dmeasure3src4core14convert__error(_M0FP410yangyiding15cairn_2dmeasure3src4core17unit__error__code(_msg), _msg, "measure 无法构造");
      }
      const _bind$7 = _M0FP410yangyiding15cairn_2dmeasure3src4core10m__convert(m, tgt_atoms);
      let converted;
      if (_bind$7.$tag === 1) {
        const _Ok = _bind$7;
        converted = _Ok._0;
      } else {
        const _Err = _bind$7;
        const _msg = _Err._0;
        return _M0FP410yangyiding15cairn_2dmeasure3src4core14convert__error(_M0FP410yangyiding15cairn_2dmeasure3src4core17unit__error__code(_msg), _msg, "换算要求源单位与目标单位量纲一致");
      }
      const _bind$8 = _M0FP410yangyiding15cairn_2dmeasure3src4core10m__display(converted);
      const _cv = _bind$8._0;
      const _cu = _bind$8._1;
      const _cunit = _bind$8._2;
      return _M0MPC14json4Json17stringify_2einner(_M0FP410yangyiding15cairn_2dmeasure3src4core4jobj(new _M0TPB5ArrayGUsRPC14json4JsonEE([{ _0: "ok", _1: _M0FP410yangyiding15cairn_2dmeasure3src4core5jbool(true) }, { _0: "measure", _1: _M0FP410yangyiding15cairn_2dmeasure3src4core4jobj(new _M0TPB5ArrayGUsRPC14json4JsonEE([{ _0: "value", _1: _M0FP410yangyiding15cairn_2dmeasure3src4core4jnum(_cv) }, { _0: "uncertainty", _1: _M0FP410yangyiding15cairn_2dmeasure3src4core4jnum(_cu) }, { _0: "unit", _1: _M0FP410yangyiding15cairn_2dmeasure3src4core4jstr(_cunit) }], 3)) }], 2)), false, 0, undefined);
    } else {
      const _Some = _bind;
      const _d = _Some;
      return _M0FP410yangyiding15cairn_2dmeasure3src4core22errors__only__response(new _M0TPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE([_d], 1));
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core13ascii__eq__ci(a, b) {
    if (a.length !== b.length) {
      return false;
    }
    const _bind = a.length;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < _bind) {
        const x = i >>> 0 < a.length ? a.charCodeAt(i) : $oob();
        const y = i >>> 0 < b.length ? b.charCodeAt(i) : $oob();
        const xl = x >= 65 && x <= 90 ? x + 32 | 0 : x;
        const yl = y >= 65 && y <= 90 ? y + 32 | 0 : y;
        if (xl !== yl) {
          return false;
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return true;
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core8lx__prec(e) {
    switch (e.$tag) {
      case 8: {
        return 0;
      }
      case 7: {
        return 0;
      }
      case 5: {
        const _EBinop = e;
        const _op = _EBinop._0;
        return _op === "+" || _op === "-" ? 1 : _op === "^" ? 3 : 2;
      }
      default: {
        return 4;
      }
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core10lx__escape(s) {
    const b = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    const n = s.length;
    let i = 0;
    while (true) {
      if (i < n) {
        const _tmp = i;
        const u = _tmp >>> 0 < s.length ? s.charCodeAt(_tmp) : $oob();
        if (u >= 55296 && (u <= 56319 && (i + 1 | 0) < n)) {
          const _bind = i;
          const _bind$2 = i + 2 | 0;
          const _bind$3 = s.length;
          const _bind$4 = _M0MPC16string6String28unsafe__clamp__start__offset(s, 0, _bind$3, _bind);
          const _bind$5 = _M0MPC16string6String26unsafe__clamp__end__offset(s, 0, _bind$4, _bind$3, _bind$2);
          const _p = _M0MPC16string10StringView9to__owned(new _M0TPC16string10StringView(s, _bind$4, _bind$5));
          b.val = `${b.val}${_p}`;
          i = i + 2 | 0;
          continue;
        }
        switch (u) {
          case 95: {
            const _p = "\\_";
            b.val = `${b.val}${_p}`;
            break;
          }
          case 36: {
            const _p$2 = "\\$";
            b.val = `${b.val}${_p$2}`;
            break;
          }
          case 35: {
            const _p$3 = "\\#";
            b.val = `${b.val}${_p$3}`;
            break;
          }
          case 37: {
            const _p$4 = "\\%";
            b.val = `${b.val}${_p$4}`;
            break;
          }
          case 38: {
            const _p$5 = "\\&";
            b.val = `${b.val}${_p$5}`;
            break;
          }
          case 123: {
            const _p$6 = "\\{";
            b.val = `${b.val}${_p$6}`;
            break;
          }
          case 125: {
            const _p$7 = "\\}";
            b.val = `${b.val}${_p$7}`;
            break;
          }
          default: {
            const _bind = i;
            const _bind$2 = i + 1 | 0;
            const _bind$3 = s.length;
            const _bind$4 = _M0MPC16string6String28unsafe__clamp__start__offset(s, 0, _bind$3, _bind);
            const _bind$5 = _M0MPC16string6String26unsafe__clamp__end__offset(s, 0, _bind$4, _bind$3, _bind$2);
            const _p$8 = _M0MPC16string10StringView9to__owned(new _M0TPC16string10StringView(s, _bind$4, _bind$5));
            b.val = `${b.val}${_p$8}`;
          }
        }
        i = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return b.val;
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core8lx__name(n) {
    let simple;
    if (n.length === 1) {
      const u = 0 >>> 0 < n.length ? n.charCodeAt(0) : $oob();
      simple = u >= 65 && u <= 90 || u >= 97 && u <= 122;
    } else {
      simple = false;
    }
    if (simple) {
      return n;
    } else {
      const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
      const _p = "\\text{";
      _string_builder.val = `${_string_builder.val}${_p}`;
      _M0MPB13StringBuilder13write__objectGsE(_string_builder, _M0FP410yangyiding15cairn_2dmeasure3src4core10lx__escape(n));
      const _p$2 = "}";
      _string_builder.val = `${_string_builder.val}${_p$2}`;
      return _string_builder.val;
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core15find__neg__atom(atoms) {
    const _bind = atoms.len;
    const _bind$2 = atoms.buf;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind) {
        const a = _bind$2[_];
        if (a.power < 0) {
          return a;
        }
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    if (0 >= atoms.len) {
      $panic();
    }
    return atoms.buf[0];
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core8lx__unit(atoms) {
    const num = new _M0TPB5ArrayGsE([], 0);
    const den = new _M0TPB5ArrayGsE([], 0);
    const _bind = atoms.len;
    const _bind$2 = atoms.buf;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind) {
        const a = _bind$2[_];
        if (a.power > 0) {
          if (a.power === 1) {
            _M0MPC15array5Array4pushGRPB5ArrayGdEE(num, a.name);
          } else {
            const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
            _M0MPB13StringBuilder13write__objectGsE(_string_builder, a.name);
            const _p = "^{";
            _string_builder.val = `${_string_builder.val}${_p}`;
            _M0MPB13StringBuilder13write__objectGiE(_string_builder, a.power);
            const _p$2 = "}";
            _string_builder.val = `${_string_builder.val}${_p$2}`;
            _M0MPC15array5Array4pushGRPB5ArrayGdEE(num, _string_builder.val);
          }
        } else {
          if (a.power < 0) {
            const p = -a.power | 0;
            if (p === 1) {
              _M0MPC15array5Array4pushGRPB5ArrayGdEE(den, a.name);
            } else {
              const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
              _M0MPB13StringBuilder13write__objectGsE(_string_builder, a.name);
              const _p = "^{";
              _string_builder.val = `${_string_builder.val}${_p}`;
              _M0MPB13StringBuilder13write__objectGiE(_string_builder, p);
              const _p$2 = "}";
              _string_builder.val = `${_string_builder.val}${_p$2}`;
              _M0MPC15array5Array4pushGRPB5ArrayGdEE(den, _string_builder.val);
            }
          }
        }
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    const ns = _M0FP410yangyiding15cairn_2dmeasure3src4core9join__str(num, " \\cdot ");
    const ds = _M0FP410yangyiding15cairn_2dmeasure3src4core9join__str(den, " \\cdot ");
    if (den.len === 0) {
      return ns.length === 0 ? "1" : ns;
    } else {
      if (num.len === 0) {
        if (den.len === 1) {
          const a = _M0FP410yangyiding15cairn_2dmeasure3src4core15find__neg__atom(atoms);
          const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
          _M0MPB13StringBuilder13write__objectGsE(_string_builder, a.name);
          const _p = "^{";
          _string_builder.val = `${_string_builder.val}${_p}`;
          _M0MPB13StringBuilder13write__objectGiE(_string_builder, a.power);
          const _p$2 = "}";
          _string_builder.val = `${_string_builder.val}${_p$2}`;
          return _string_builder.val;
        } else {
          const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
          const _p = "1/(";
          _string_builder.val = `${_string_builder.val}${_p}`;
          _M0MPB13StringBuilder13write__objectGsE(_string_builder, ds);
          const _p$2 = ")";
          _string_builder.val = `${_string_builder.val}${_p$2}`;
          return _string_builder.val;
        }
      } else {
        const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        _M0MPB13StringBuilder13write__objectGsE(_string_builder, ns);
        const _p = "/";
        _string_builder.val = `${_string_builder.val}${_p}`;
        _M0MPB13StringBuilder13write__objectGsE(_string_builder, ds);
        return _string_builder.val;
      }
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core8lx__expr(e) {
    switch (e.$tag) {
      case 0: {
        const _ELitInt = e;
        return _ELitInt._1;
      }
      case 1: {
        const _ELitReal = e;
        return _ELitReal._1;
      }
      case 3: {
        const _EVar = e;
        const _n = _EVar._0;
        return _M0FP410yangyiding15cairn_2dmeasure3src4core8lx__name(_n);
      }
      case 9: {
        const _EGroup = e;
        const _x = _EGroup._0;
        const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        const _p = "(";
        _string_builder.val = `${_string_builder.val}${_p}`;
        _M0MPB13StringBuilder13write__objectGsE(_string_builder, _M0FP410yangyiding15cairn_2dmeasure3src4core8lx__expr(_x));
        const _p$2 = ")";
        _string_builder.val = `${_string_builder.val}${_p$2}`;
        return _string_builder.val;
      }
      case 6: {
        const _ENeg = e;
        const _x$2 = _ENeg._0;
        const _string_builder$2 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        const _p$3 = "-";
        _string_builder$2.val = `${_string_builder$2.val}${_p$3}`;
        _M0MPB13StringBuilder13write__objectGsE(_string_builder$2, _M0FP410yangyiding15cairn_2dmeasure3src4core2lx(_x$2, 2));
        return _string_builder$2.val;
      }
      case 5: {
        const _EBinop = e;
        const _op = _EBinop._0;
        const _l = _EBinop._1;
        const _r = _EBinop._2;
        if (_op === "^") {
          const _string_builder$3 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
          _M0MPB13StringBuilder13write__objectGsE(_string_builder$3, _M0FP410yangyiding15cairn_2dmeasure3src4core13lx__pow__base(_l));
          const _p$4 = "^{";
          _string_builder$3.val = `${_string_builder$3.val}${_p$4}`;
          _M0MPB13StringBuilder13write__objectGsE(_string_builder$3, _M0FP410yangyiding15cairn_2dmeasure3src4core2lx(_r, 0));
          const _p$5 = "}";
          _string_builder$3.val = `${_string_builder$3.val}${_p$5}`;
          return _string_builder$3.val;
        } else {
          if (_op === "+") {
            const _string_builder$3 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
            _M0MPB13StringBuilder13write__objectGsE(_string_builder$3, _M0FP410yangyiding15cairn_2dmeasure3src4core2lx(_l, 1));
            const _p$4 = " + ";
            _string_builder$3.val = `${_string_builder$3.val}${_p$4}`;
            _M0MPB13StringBuilder13write__objectGsE(_string_builder$3, _M0FP410yangyiding15cairn_2dmeasure3src4core2lx(_r, 1));
            return _string_builder$3.val;
          } else {
            if (_op === "-") {
              const _string_builder$3 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
              _M0MPB13StringBuilder13write__objectGsE(_string_builder$3, _M0FP410yangyiding15cairn_2dmeasure3src4core2lx(_l, 1));
              const _p$4 = " - ";
              _string_builder$3.val = `${_string_builder$3.val}${_p$4}`;
              _M0MPB13StringBuilder13write__objectGsE(_string_builder$3, _M0FP410yangyiding15cairn_2dmeasure3src4core2lx(_r, 2));
              return _string_builder$3.val;
            } else {
              if (_op === "*") {
                const _string_builder$3 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
                _M0MPB13StringBuilder13write__objectGsE(_string_builder$3, _M0FP410yangyiding15cairn_2dmeasure3src4core2lx(_l, 2));
                const _p$4 = " \\cdot ";
                _string_builder$3.val = `${_string_builder$3.val}${_p$4}`;
                _M0MPB13StringBuilder13write__objectGsE(_string_builder$3, _M0FP410yangyiding15cairn_2dmeasure3src4core2lx(_r, 2));
                return _string_builder$3.val;
              } else {
                const _string_builder$3 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
                _M0MPB13StringBuilder13write__objectGsE(_string_builder$3, _M0FP410yangyiding15cairn_2dmeasure3src4core2lx(_l, 2));
                const _p$4 = " / ";
                _string_builder$3.val = `${_string_builder$3.val}${_p$4}`;
                _M0MPB13StringBuilder13write__objectGsE(_string_builder$3, _M0FP410yangyiding15cairn_2dmeasure3src4core2lx(_r, 3));
                return _string_builder$3.val;
              }
            }
          }
        }
      }
      case 7: {
        const _ERange = e;
        const _l$2 = _ERange._0;
        const _r$2 = _ERange._1;
        const _s = _ERange._2;
        const _string_builder$3 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        _M0MPB13StringBuilder13write__objectGsE(_string_builder$3, _M0FP410yangyiding15cairn_2dmeasure3src4core2lx(_l$2, 0));
        const _p$4 = "..";
        _string_builder$3.val = `${_string_builder$3.val}${_p$4}`;
        _M0MPB13StringBuilder13write__objectGsE(_string_builder$3, _M0FP410yangyiding15cairn_2dmeasure3src4core2lx(_r$2, 0));
        const base = _string_builder$3.val;
        if (_s === undefined) {
          return base;
        } else {
          const _Some = _s;
          const _se = _Some;
          const _string_builder$4 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
          _M0MPB13StringBuilder13write__objectGsE(_string_builder$4, base);
          const _p$5 = "..";
          _string_builder$4.val = `${_string_builder$4.val}${_p$5}`;
          _M0MPB13StringBuilder13write__objectGsE(_string_builder$4, _M0FP410yangyiding15cairn_2dmeasure3src4core2lx(_se, 0));
          return _string_builder$4.val;
        }
      }
      case 8: {
        const _EEq = e;
        const _l$3 = _EEq._0;
        const _r$3 = _EEq._1;
        const _string_builder$4 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        _M0MPB13StringBuilder13write__objectGsE(_string_builder$4, _M0FP410yangyiding15cairn_2dmeasure3src4core2lx(_l$3, 0));
        const _p$5 = " = ";
        _string_builder$4.val = `${_string_builder$4.val}${_p$5}`;
        _M0MPB13StringBuilder13write__objectGsE(_string_builder$4, _M0FP410yangyiding15cairn_2dmeasure3src4core2lx(_r$3, 0));
        return _string_builder$4.val;
      }
      case 2: {
        const _EMeasure = e;
        const _sigma = _EMeasure._1;
        const _ct = _EMeasure._2;
        const _st = _EMeasure._3;
        const _atoms = _EMeasure._4;
        const b = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        if (_sigma.$tag === 1) {
          const _string_builder$5 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
          const _p$6 = "(";
          _string_builder$5.val = `${_string_builder$5.val}${_p$6}`;
          _M0MPB13StringBuilder13write__objectGsE(_string_builder$5, _ct);
          const _p$7 = " \\pm ";
          _string_builder$5.val = `${_string_builder$5.val}${_p$7}`;
          _M0MPB13StringBuilder13write__objectGsE(_string_builder$5, _st);
          const _p$8 = ")";
          _string_builder$5.val = `${_string_builder$5.val}${_p$8}`;
          const _p$9 = _string_builder$5.val;
          b.val = `${b.val}${_p$9}`;
        } else {
          b.val = `${b.val}${_ct}`;
        }
        if (_atoms.len > 0) {
          const _p$6 = "\\ ";
          b.val = `${b.val}${_p$6}`;
          const _p$7 = _M0FP410yangyiding15cairn_2dmeasure3src4core8lx__unit(_atoms);
          b.val = `${b.val}${_p$7}`;
        }
        return b.val;
      }
      default: {
        const _ECall = e;
        const _name = _ECall._0;
        const _args = _ECall._1;
        if (_M0FP410yangyiding15cairn_2dmeasure3src4core13ascii__eq__ci(_name, "sqrt") && _args.len === 1) {
          const _string_builder$5 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
          const _p$6 = "\\sqrt{";
          _string_builder$5.val = `${_string_builder$5.val}${_p$6}`;
          if (0 >= _args.len) {
            $panic();
          }
          _M0MPB13StringBuilder13write__objectGsE(_string_builder$5, _M0FP410yangyiding15cairn_2dmeasure3src4core8lx__expr(_args.buf[0]));
          const _p$7 = "}";
          _string_builder$5.val = `${_string_builder$5.val}${_p$7}`;
          return _string_builder$5.val;
        } else {
          if (_M0FP410yangyiding15cairn_2dmeasure3src4core13ascii__eq__ci(_name, "sin") && _args.len === 1) {
            const _string_builder$5 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
            const _p$6 = "\\sin(";
            _string_builder$5.val = `${_string_builder$5.val}${_p$6}`;
            if (0 >= _args.len) {
              $panic();
            }
            _M0MPB13StringBuilder13write__objectGsE(_string_builder$5, _M0FP410yangyiding15cairn_2dmeasure3src4core8lx__expr(_args.buf[0]));
            const _p$7 = ")";
            _string_builder$5.val = `${_string_builder$5.val}${_p$7}`;
            return _string_builder$5.val;
          } else {
            if (_M0FP410yangyiding15cairn_2dmeasure3src4core13ascii__eq__ci(_name, "cos") && _args.len === 1) {
              const _string_builder$5 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
              const _p$6 = "\\cos(";
              _string_builder$5.val = `${_string_builder$5.val}${_p$6}`;
              if (0 >= _args.len) {
                $panic();
              }
              _M0MPB13StringBuilder13write__objectGsE(_string_builder$5, _M0FP410yangyiding15cairn_2dmeasure3src4core8lx__expr(_args.buf[0]));
              const _p$7 = ")";
              _string_builder$5.val = `${_string_builder$5.val}${_p$7}`;
              return _string_builder$5.val;
            } else {
              if (_M0FP410yangyiding15cairn_2dmeasure3src4core13ascii__eq__ci(_name, "solve")) {
                const b$2 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
                const _p$6 = "\\text{solve}[";
                b$2.val = `${b$2.val}${_p$6}`;
                const _bind = _args.len;
                const _bind$2 = _args.buf;
                let _tmp = 0;
                while (true) {
                  const i = _tmp;
                  if (i < _bind) {
                    const a = _bind$2[i];
                    if (i > 0) {
                      const _p$7 = ", ";
                      b$2.val = `${b$2.val}${_p$7}`;
                    }
                    const _p$7 = _M0FP410yangyiding15cairn_2dmeasure3src4core8lx__expr(a);
                    b$2.val = `${b$2.val}${_p$7}`;
                    _tmp = i + 1 | 0;
                    continue;
                  } else {
                    break;
                  }
                }
                const _p$7 = "]";
                b$2.val = `${b$2.val}${_p$7}`;
                return b$2.val;
              } else {
                if (_M0FP410yangyiding15cairn_2dmeasure3src4core13ascii__eq__ci(_name, "each")) {
                  const b$2 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
                  const _p$6 = "\\text{each}[";
                  b$2.val = `${b$2.val}${_p$6}`;
                  const _bind = _args.len;
                  const _bind$2 = _args.buf;
                  let _tmp = 0;
                  while (true) {
                    const i = _tmp;
                    if (i < _bind) {
                      const a = _bind$2[i];
                      if (i > 0) {
                        const _p$7 = ", ";
                        b$2.val = `${b$2.val}${_p$7}`;
                      }
                      const _p$7 = _M0FP410yangyiding15cairn_2dmeasure3src4core8lx__expr(a);
                      b$2.val = `${b$2.val}${_p$7}`;
                      _tmp = i + 1 | 0;
                      continue;
                    } else {
                      break;
                    }
                  }
                  const _p$7 = "]";
                  b$2.val = `${b$2.val}${_p$7}`;
                  return b$2.val;
                } else {
                  const b$2 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
                  const _p$6 = _M0FP410yangyiding15cairn_2dmeasure3src4core8lx__name(_name);
                  b$2.val = `${b$2.val}${_p$6}`;
                  const _p$7 = "[";
                  b$2.val = `${b$2.val}${_p$7}`;
                  const _bind = _args.len;
                  const _bind$2 = _args.buf;
                  let _tmp = 0;
                  while (true) {
                    const i = _tmp;
                    if (i < _bind) {
                      const a = _bind$2[i];
                      if (i > 0) {
                        const _p$8 = ", ";
                        b$2.val = `${b$2.val}${_p$8}`;
                      }
                      const _p$8 = _M0FP410yangyiding15cairn_2dmeasure3src4core8lx__expr(a);
                      b$2.val = `${b$2.val}${_p$8}`;
                      _tmp = i + 1 | 0;
                      continue;
                    } else {
                      break;
                    }
                  }
                  const _p$8 = "]";
                  b$2.val = `${b$2.val}${_p$8}`;
                  return b$2.val;
                }
              }
            }
          }
        }
      }
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core2lx(e, min_prec) {
    const core = _M0FP410yangyiding15cairn_2dmeasure3src4core8lx__expr(e);
    if (_M0FP410yangyiding15cairn_2dmeasure3src4core8lx__prec(e) < min_prec) {
      const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
      const _p = "(";
      _string_builder.val = `${_string_builder.val}${_p}`;
      _M0MPB13StringBuilder13write__objectGsE(_string_builder, core);
      const _p$2 = ")";
      _string_builder.val = `${_string_builder.val}${_p$2}`;
      return _string_builder.val;
    } else {
      return core;
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core13lx__pow__base(e) {
    if (_M0FP410yangyiding15cairn_2dmeasure3src4core8lx__prec(e) < 4) {
      const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
      const _p = "(";
      _string_builder.val = `${_string_builder.val}${_p}`;
      _M0MPB13StringBuilder13write__objectGsE(_string_builder, _M0FP410yangyiding15cairn_2dmeasure3src4core8lx__expr(e));
      const _p$2 = ")";
      _string_builder.val = `${_string_builder.val}${_p$2}`;
      return _string_builder.val;
    } else {
      return _M0FP410yangyiding15cairn_2dmeasure3src4core8lx__expr(e);
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core8lx__stmt(s) {
    switch (s.$tag) {
      case 0: {
        const _SAssign = s;
        const _n = _SAssign._0;
        const _e = _SAssign._1;
        const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        _M0MPB13StringBuilder13write__objectGsE(_string_builder, _M0FP410yangyiding15cairn_2dmeasure3src4core8lx__name(_n));
        const _p = " = ";
        _string_builder.val = `${_string_builder.val}${_p}`;
        _M0MPB13StringBuilder13write__objectGsE(_string_builder, _M0FP410yangyiding15cairn_2dmeasure3src4core8lx__expr(_e));
        return _string_builder.val;
      }
      case 1: {
        const _SDef = s;
        const _n$2 = _SDef._0;
        const _ps = _SDef._1;
        const _body = _SDef._2;
        const b = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        const _p$2 = "\\text{def}\\ ";
        b.val = `${b.val}${_p$2}`;
        const _p$3 = _M0FP410yangyiding15cairn_2dmeasure3src4core8lx__name(_n$2);
        b.val = `${b.val}${_p$3}`;
        const _p$4 = "[";
        b.val = `${b.val}${_p$4}`;
        const _bind = _ps.len;
        const _bind$2 = _ps.buf;
        let _tmp = 0;
        while (true) {
          const i = _tmp;
          if (i < _bind) {
            const p = _bind$2[i];
            if (i > 0) {
              const _p$5 = ", ";
              b.val = `${b.val}${_p$5}`;
            }
            const _p$5 = _M0FP410yangyiding15cairn_2dmeasure3src4core8lx__name(p);
            b.val = `${b.val}${_p$5}`;
            _tmp = i + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        const _p$5 = "] := ";
        b.val = `${b.val}${_p$5}`;
        const _p$6 = _M0FP410yangyiding15cairn_2dmeasure3src4core8lx__stmt(_body);
        b.val = `${b.val}${_p$6}`;
        return b.val;
      }
      default: {
        const _SExpr = s;
        const _e$2 = _SExpr._0;
        return _M0FP410yangyiding15cairn_2dmeasure3src4core8lx__expr(_e$2);
      }
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core16parse__int__text(s) {
    let v = 0n;
    const _bind = s.length;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < _bind) {
        const d = BigInt.asUintN(64, BigInt((i >>> 0 < s.length ? s.charCodeAt(i) : $oob()) - 48 | 0));
        v = BigInt.asUintN(64, BigInt.asUintN(64, v * 10n) + d);
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return v;
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core15sigma__text__of(t) {
    const _bind = t.tok;
    switch (_bind.$tag) {
      case 0: {
        const _TInt = _bind;
        return _TInt._1;
      }
      case 1: {
        const _TReal = _bind;
        return _TReal._1;
      }
      default: {
        return "";
      }
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core19unknown__unit__diag(p, t, name) {
    const cands = _M0FP410yangyiding15cairn_2dmeasure3src4core14nearest__units(name);
    let message;
    if (cands.len > 0) {
      const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
      const _p = "未知的单位 ";
      _string_builder.val = `${_string_builder.val}${_p}`;
      _M0MPB13StringBuilder13write__objectGsE(_string_builder, name);
      const _p$2 = ",最近的候选:";
      _string_builder.val = `${_string_builder.val}${_p$2}`;
      _M0MPB13StringBuilder13write__objectGsE(_string_builder, _M0FP410yangyiding15cairn_2dmeasure3src4core9join__str(cands, "、"));
      message = _string_builder.val;
    } else {
      const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
      const _p = "未知的单位 ";
      _string_builder.val = `${_string_builder.val}${_p}`;
      _M0MPB13StringBuilder13write__objectGsE(_string_builder, name);
      message = _string_builder.val;
    }
    return _M0FP410yangyiding15cairn_2dmeasure3src4core12p__diag__tok(p, "undefined", t, message, "");
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core16try__parse__unit(p) {
    const t = _M0FP410yangyiding15cairn_2dmeasure3src4core7p__peek(p);
    const _bind = t.tok;
    if (_bind.$tag === 2) {
      const _TIdent = _bind;
      const _uname = _TIdent._0;
      const _umarker = _TIdent._1;
      if (_umarker) {
        return new _M0DTPB6ResultGORPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core8UnitAtomERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core12p__diag__tok(p, "syntax", t, "单位名不能带形参标记", ""));
      }
      if (!t.gap) {
        return new _M0DTPB6ResultGORPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core8UnitAtomERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core12p__diag__tok(p, "syntax", t, "数值与单位之间需要空格,试试 2 cm", ""));
      }
      if (!_M0FP410yangyiding15cairn_2dmeasure3src4core15is__known__unit(_uname)) {
        return new _M0DTPB6ResultGORPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core8UnitAtomERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core19unknown__unit__diag(p, t, _uname));
      }
      const _bind$2 = _M0FP410yangyiding15cairn_2dmeasure3src4core17parse__unit__tail(p, _uname, t);
      if (_bind$2.$tag === 0) {
        const _Err = _bind$2;
        const _d = _Err._0;
        return new _M0DTPB6ResultGORPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core8UnitAtomERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
      } else {
        const _Ok = _bind$2;
        const _atoms = _Ok._0;
        return new _M0DTPB6ResultGORPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core8UnitAtomERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(_atoms);
      }
    } else {
      return new _M0DTPB6ResultGORPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core8UnitAtomERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(undefined);
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core13after__number(p, t, center, center_text, is_int) {
    const nt = _M0FP410yangyiding15cairn_2dmeasure3src4core7p__peek(p);
    const _bind = nt.tok;
    switch (_bind.$tag) {
      case 17: {
        _M0FP410yangyiding15cairn_2dmeasure3src4core7p__next(p);
        const et = _M0FP410yangyiding15cairn_2dmeasure3src4core7p__next(p);
        const _bind$2 = et.tok;
        let sigma;
        switch (_bind$2.$tag) {
          case 0: {
            const _TInt = _bind$2;
            const _v = _TInt._0;
            sigma = $f64_convert_i64(BigInt.asIntN(64, _v));
            break;
          }
          case 1: {
            const _TReal = _bind$2;
            sigma = _TReal._0;
            break;
          }
          case 3: {
            const nt2 = _M0FP410yangyiding15cairn_2dmeasure3src4core7p__next(p);
            const _bind$3 = nt2.tok;
            switch (_bind$3.$tag) {
              case 0: {
                const _TInt$2 = _bind$3;
                const _v$2 = _TInt$2._0;
                sigma = $f64_convert_i64(BigInt.asIntN(64, _v$2));
                break;
              }
              case 1: {
                const _TReal$2 = _bind$3;
                sigma = _TReal$2._0;
                break;
              }
              default: {
                return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core12p__diag__tok(p, "syntax", nt2, "± 后需要一个非负数值", ""));
              }
            }
            break;
          }
          case 4: {
            return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core12p__diag__tok(p, "domain", et, "不确定度不能为负", "试试 2 ± 0.1 cm"));
          }
          default: {
            return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core12p__diag__tok(p, "syntax", et, "± 后需要一个非负数值", ""));
          }
        }
        if (sigma < 0) {
          return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core12p__diag__tok(p, "domain", et, "不确定度不能为负", "试试 2 ± 0.1 cm"));
        }
        const _bind$4 = _M0FP410yangyiding15cairn_2dmeasure3src4core16try__parse__unit(p);
        let atoms;
        if (_bind$4.$tag === 0) {
          const _Err = _bind$4;
          const _d = _Err._0;
          return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
        } else {
          const _Ok = _bind$4;
          const _x = _Ok._0;
          if (_x === undefined) {
            atoms = new _M0TPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core8UnitAtomE([], 0);
          } else {
            const _Some = _x;
            atoms = _Some;
          }
        }
        p.measure_node = p.measure_node + 1 | 0;
        return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0DTP410yangyiding15cairn_2dmeasure3src4core4Expr8EMeasure(center, new _M0DTPC16option6OptionGdE4Some(sigma), center_text, _M0FP410yangyiding15cairn_2dmeasure3src4core15sigma__text__of(et), atoms, new _M0TP410yangyiding15cairn_2dmeasure3src4core4Span(t.line, t.col_start, t.col_end), p.measure_node));
      }
      case 2: {
        const _TIdent = _bind;
        const _uname = _TIdent._0;
        const _umarker = _TIdent._1;
        if (_umarker) {
          return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core12p__diag__tok(p, "syntax", nt, "单位名不能带形参标记", ""));
        }
        if (!nt.gap) {
          return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core12p__diag__tok(p, "syntax", nt, "数值与单位之间需要空格,试试 2 cm", ""));
        }
        if (!_M0FP410yangyiding15cairn_2dmeasure3src4core15is__known__unit(_uname)) {
          return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core19unknown__unit__diag(p, nt, _uname));
        }
        const _bind$5 = _M0FP410yangyiding15cairn_2dmeasure3src4core17parse__unit__tail(p, _uname, nt);
        if (_bind$5.$tag === 0) {
          const _Err = _bind$5;
          const _d = _Err._0;
          return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
        } else {
          const _Ok = _bind$5;
          const _atoms = _Ok._0;
          p.measure_node = p.measure_node + 1 | 0;
          return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0DTP410yangyiding15cairn_2dmeasure3src4core4Expr8EMeasure(center, _M0DTPC16option6OptionGdE4None__, center_text, "", _atoms, new _M0TP410yangyiding15cairn_2dmeasure3src4core4Span(t.line, t.col_start, t.col_end), p.measure_node));
        }
      }
      default: {
        if (is_int) {
          const _bind$6 = _M0FP410yangyiding15cairn_2dmeasure3src4core16parse__int__text(center_text);
          if (_bind$6 === undefined) {
            return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0DTP410yangyiding15cairn_2dmeasure3src4core4Expr8ELitReal(center, center_text, new _M0TP410yangyiding15cairn_2dmeasure3src4core4Span(t.line, t.col_start, t.col_end)));
          } else {
            const _Some = _bind$6;
            const _iv = _Some;
            return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0DTP410yangyiding15cairn_2dmeasure3src4core4Expr7ELitInt(_iv, center_text, new _M0TP410yangyiding15cairn_2dmeasure3src4core4Span(t.line, t.col_start, t.col_end)));
          }
        } else {
          return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0DTP410yangyiding15cairn_2dmeasure3src4core4Expr8ELitReal(center, center_text, new _M0TP410yangyiding15cairn_2dmeasure3src4core4Span(t.line, t.col_start, t.col_end)));
        }
      }
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core11parse__expr(p, allow_eq) {
    const _bind = _M0FP410yangyiding15cairn_2dmeasure3src4core12parse__range(p);
    if (_bind.$tag === 0) {
      const _Err = _bind;
      const _d = _Err._0;
      return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
    } else {
      const _Ok = _bind;
      const _lv = _Ok._0;
      const t = _M0FP410yangyiding15cairn_2dmeasure3src4core7p__peek(p);
      const _bind$2 = t.tok;
      if (_bind$2.$tag === 14) {
        if (!allow_eq) {
          return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core12p__diag__tok(p, "syntax", t, "== 只能出现在 solve 的第一参数中", ""));
        }
        _M0FP410yangyiding15cairn_2dmeasure3src4core7p__next(p);
        const _bind$3 = _M0FP410yangyiding15cairn_2dmeasure3src4core12parse__range(p);
        if (_bind$3.$tag === 0) {
          const _Err = _bind$3;
          const _d = _Err._0;
          return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
        } else {
          const _Ok$2 = _bind$3;
          const _r = _Ok$2._0;
          return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0DTP410yangyiding15cairn_2dmeasure3src4core4Expr3EEq(_lv, _r, new _M0TP410yangyiding15cairn_2dmeasure3src4core4Span(t.line, t.col_start, t.col_end)));
        }
      } else {
        return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(_lv);
      }
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core12parse__range(p) {
    const _bind = _M0FP410yangyiding15cairn_2dmeasure3src4core10parse__add(p);
    if (_bind.$tag === 0) {
      const _Err = _bind;
      const _d = _Err._0;
      return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
    } else {
      const _Ok = _bind;
      const _l = _Ok._0;
      const t = _M0FP410yangyiding15cairn_2dmeasure3src4core7p__peek(p);
      const _bind$2 = t.tok;
      let _tmp;
      if (_bind$2.$tag === 13) {
        _tmp = true;
      } else {
        _tmp = false;
      }
      if (!_tmp) {
        return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(_l);
      }
      _M0FP410yangyiding15cairn_2dmeasure3src4core7p__next(p);
      const _bind$3 = _M0FP410yangyiding15cairn_2dmeasure3src4core10parse__add(p);
      if (_bind$3.$tag === 0) {
        const _Err = _bind$3;
        const _d = _Err._0;
        return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
      } else {
        const _Ok$2 = _bind$3;
        const _r = _Ok$2._0;
        const t2 = _M0FP410yangyiding15cairn_2dmeasure3src4core7p__peek(p);
        const _bind$4 = t2.tok;
        if (_bind$4.$tag === 13) {
          _M0FP410yangyiding15cairn_2dmeasure3src4core7p__next(p);
          const _bind$5 = _M0FP410yangyiding15cairn_2dmeasure3src4core10parse__add(p);
          if (_bind$5.$tag === 0) {
            const _Err = _bind$5;
            const _d = _Err._0;
            return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
          } else {
            const _Ok$3 = _bind$5;
            const _s = _Ok$3._0;
            return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0DTP410yangyiding15cairn_2dmeasure3src4core4Expr6ERange(_l, _r, _s, new _M0TP410yangyiding15cairn_2dmeasure3src4core4Span(t.line, t.col_start, t.col_end)));
          }
        } else {
          return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0DTP410yangyiding15cairn_2dmeasure3src4core4Expr6ERange(_l, _r, undefined, new _M0TP410yangyiding15cairn_2dmeasure3src4core4Span(t.line, t.col_start, t.col_end)));
        }
      }
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core10parse__add(p) {
    const _bind = _M0FP410yangyiding15cairn_2dmeasure3src4core10parse__mul(p);
    if (_bind.$tag === 0) {
      const _Err = _bind;
      const _d = _Err._0;
      return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
    } else {
      const _Ok = _bind;
      const _l0 = _Ok._0;
      let l = _l0;
      while (true) {
        const t = _M0FP410yangyiding15cairn_2dmeasure3src4core7p__peek(p);
        const _bind$2 = t.tok;
        let op;
        if (_bind$2.$tag === 3) {
          op = "+";
        } else {
          const _bind$3 = t.tok;
          if (_bind$3.$tag === 4) {
            op = "-";
          } else {
            return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(l);
          }
        }
        _M0FP410yangyiding15cairn_2dmeasure3src4core7p__next(p);
        const _bind$3 = _M0FP410yangyiding15cairn_2dmeasure3src4core10parse__mul(p);
        if (_bind$3.$tag === 0) {
          const _Err = _bind$3;
          const _d = _Err._0;
          return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
        } else {
          const _Ok$2 = _bind$3;
          const _r = _Ok$2._0;
          l = new _M0DTP410yangyiding15cairn_2dmeasure3src4core4Expr6EBinop(op, l, _r, new _M0TP410yangyiding15cairn_2dmeasure3src4core4Span(t.line, t.col_start, t.col_end));
        }
        continue;
      }
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core10parse__mul(p) {
    const _bind = _M0FP410yangyiding15cairn_2dmeasure3src4core12parse__unary(p);
    if (_bind.$tag === 0) {
      const _Err = _bind;
      const _d = _Err._0;
      return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
    } else {
      const _Ok = _bind;
      const _l0 = _Ok._0;
      let l = _l0;
      while (true) {
        const t = _M0FP410yangyiding15cairn_2dmeasure3src4core7p__peek(p);
        const _bind$2 = t.tok;
        let op;
        if (_bind$2.$tag === 5) {
          op = "*";
        } else {
          const _bind$3 = t.tok;
          if (_bind$3.$tag === 6) {
            op = "/";
          } else {
            return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(l);
          }
        }
        _M0FP410yangyiding15cairn_2dmeasure3src4core7p__next(p);
        const _bind$3 = _M0FP410yangyiding15cairn_2dmeasure3src4core12parse__unary(p);
        if (_bind$3.$tag === 0) {
          const _Err = _bind$3;
          const _d = _Err._0;
          return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
        } else {
          const _Ok$2 = _bind$3;
          const _r = _Ok$2._0;
          l = new _M0DTP410yangyiding15cairn_2dmeasure3src4core4Expr6EBinop(op, l, _r, new _M0TP410yangyiding15cairn_2dmeasure3src4core4Span(t.line, t.col_start, t.col_end));
        }
        continue;
      }
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core12parse__unary(p) {
    while (true) {
      const t = _M0FP410yangyiding15cairn_2dmeasure3src4core7p__peek(p);
      const _bind = t.tok;
      if (_bind.$tag === 4) {
        _M0FP410yangyiding15cairn_2dmeasure3src4core7p__next(p);
        const _bind$2 = _M0FP410yangyiding15cairn_2dmeasure3src4core12parse__unary(p);
        if (_bind$2.$tag === 0) {
          const _Err = _bind$2;
          const _d = _Err._0;
          return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
        } else {
          const _Ok = _bind$2;
          const _e = _Ok._0;
          return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0DTP410yangyiding15cairn_2dmeasure3src4core4Expr4ENeg(_e, new _M0TP410yangyiding15cairn_2dmeasure3src4core4Span(t.line, t.col_start, t.col_end)));
        }
      } else {
        const _bind$2 = t.tok;
        if (_bind$2.$tag === 3) {
          _M0FP410yangyiding15cairn_2dmeasure3src4core7p__next(p);
          continue;
        } else {
          return _M0FP410yangyiding15cairn_2dmeasure3src4core10parse__pow(p);
        }
      }
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core10parse__pow(p) {
    const _bind = _M0FP410yangyiding15cairn_2dmeasure3src4core14parse__postfix(p);
    if (_bind.$tag === 0) {
      const _Err = _bind;
      const _d = _Err._0;
      return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
    } else {
      const _Ok = _bind;
      const _base = _Ok._0;
      const t = _M0FP410yangyiding15cairn_2dmeasure3src4core7p__peek(p);
      const _bind$2 = t.tok;
      if (_bind$2.$tag === 7) {
        _M0FP410yangyiding15cairn_2dmeasure3src4core7p__next(p);
        const _bind$3 = _M0FP410yangyiding15cairn_2dmeasure3src4core12parse__unary(p);
        if (_bind$3.$tag === 0) {
          const _Err = _bind$3;
          const _d = _Err._0;
          return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
        } else {
          const _Ok$2 = _bind$3;
          const _exp = _Ok$2._0;
          return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0DTP410yangyiding15cairn_2dmeasure3src4core4Expr6EBinop("^", _base, _exp, new _M0TP410yangyiding15cairn_2dmeasure3src4core4Span(t.line, t.col_start, t.col_end)));
        }
      } else {
        return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(_base);
      }
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core14parse__postfix(p) {
    const _bind = _M0FP410yangyiding15cairn_2dmeasure3src4core14parse__primary(p);
    if (_bind.$tag === 0) {
      const _Err = _bind;
      const _d = _Err._0;
      return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
    } else {
      const _Ok = _bind;
      const _e = _Ok._0;
      const t = _M0FP410yangyiding15cairn_2dmeasure3src4core7p__peek(p);
      const _bind$2 = t.tok;
      if (_bind$2.$tag === 10) {
        return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core12p__diag__tok(p, "syntax", t, "不支持连续调用或索引", ""));
      } else {
        const _bind$3 = t.tok;
        if (_bind$3.$tag === 8) {
          return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core12p__diag__tok(p, "syntax", t, "不支持隐式乘法,请写显式 *", ""));
        } else {
          return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(_e);
        }
      }
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core14parse__primary(p) {
    const t = _M0FP410yangyiding15cairn_2dmeasure3src4core7p__next(p);
    const _bind = t.tok;
    switch (_bind.$tag) {
      case 0: {
        const _TInt = _bind;
        const _v = _TInt._0;
        const _txt = _TInt._1;
        return _M0FP410yangyiding15cairn_2dmeasure3src4core13after__number(p, t, $f64_convert_i64(BigInt.asIntN(64, _v)), _txt, true);
      }
      case 1: {
        const _TReal = _bind;
        const _v$2 = _TReal._0;
        const _txt$2 = _TReal._1;
        return _M0FP410yangyiding15cairn_2dmeasure3src4core13after__number(p, t, _v$2, _txt$2, false);
      }
      case 2: {
        const _TIdent = _bind;
        const _name = _TIdent._0;
        const _marker = _TIdent._1;
        if (_marker) {
          const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
          const _p = "形参标记 _ 只能用于参数声明,试试 ";
          _string_builder.val = `${_string_builder.val}${_p}`;
          _M0MPB13StringBuilder13write__objectGsE(_string_builder, _name);
          return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core12p__diag__tok(p, "syntax", t, _string_builder.val, ""));
        }
        const t2 = _M0FP410yangyiding15cairn_2dmeasure3src4core7p__peek(p);
        const _bind$2 = t2.tok;
        if (_bind$2.$tag === 10) {
          return _M0FP410yangyiding15cairn_2dmeasure3src4core11parse__call(p, _name, t);
        } else {
          return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0DTP410yangyiding15cairn_2dmeasure3src4core4Expr4EVar(_name, new _M0TP410yangyiding15cairn_2dmeasure3src4core4Span(t.line, t.col_start, t.col_end)));
        }
      }
      case 8: {
        const _bind$3 = _M0FP410yangyiding15cairn_2dmeasure3src4core11parse__expr(p, false);
        if (_bind$3.$tag === 0) {
          const _Err = _bind$3;
          const _d = _Err._0;
          return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
        } else {
          const _Ok = _bind$3;
          const _e = _Ok._0;
          const c = _M0FP410yangyiding15cairn_2dmeasure3src4core7p__peek(p);
          const _bind$4 = c.tok;
          let _tmp;
          if (_bind$4.$tag === 9) {
            _tmp = true;
          } else {
            _tmp = false;
          }
          if (!_tmp) {
            return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core12p__diag__tok(p, "syntax", c, "缺少右括号 )", ""));
          } else {
            _M0FP410yangyiding15cairn_2dmeasure3src4core7p__next(p);
            return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0DTP410yangyiding15cairn_2dmeasure3src4core4Expr6EGroup(_e, new _M0TP410yangyiding15cairn_2dmeasure3src4core4Span(t.line, t.col_start, t.col_end)));
          }
        }
      }
      case 17: {
        return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core12p__diag__tok(p, "syntax", t, "± 需要跟在数值后面,如 2 ± 0.1 cm", ""));
      }
      case 18: {
        return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core12p__diag__tok(p, "syntax", t, "这里需要一个表达式", ""));
      }
      default: {
        return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core12p__diag__tok(p, "syntax", t, "这里需要一个表达式", ""));
      }
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core11parse__call(p, name, name_tok) {
    _M0FP410yangyiding15cairn_2dmeasure3src4core7p__next(p);
    const is_solve = _M0FP410yangyiding15cairn_2dmeasure3src4core13ascii__eq__ci(name, "solve");
    const args = new _M0TPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core4ExprE([], 0);
    const _bind = _M0FP410yangyiding15cairn_2dmeasure3src4core7p__peek(p).tok;
    if (_bind.$tag === 11) {
      const rb = _M0FP410yangyiding15cairn_2dmeasure3src4core7p__next(p);
      return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core7p__diag(p, "params", name_tok.line, name_tok.col_start, rb.col_end, "调用至少需要一个实参", ""));
    }
    while (true) {
      const allow = is_solve && args.len === 0;
      const _bind$2 = _M0FP410yangyiding15cairn_2dmeasure3src4core11parse__expr(p, allow);
      if (_bind$2.$tag === 0) {
        const _Err = _bind$2;
        const _d = _Err._0;
        return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
      } else {
        const _Ok = _bind$2;
        const _e = _Ok._0;
        _M0MPC15array5Array4pushGRPB5ArrayGdEE(args, _e);
      }
      const t = _M0FP410yangyiding15cairn_2dmeasure3src4core7p__peek(p);
      const _bind$3 = t.tok;
      if (_bind$3.$tag === 12) {
        _M0FP410yangyiding15cairn_2dmeasure3src4core7p__next(p);
        continue;
      }
      const _bind$4 = t.tok;
      if (_bind$4.$tag === 11) {
        _M0FP410yangyiding15cairn_2dmeasure3src4core7p__next(p);
        break;
      }
      const _bind$5 = t.tok;
      if (_bind$5.$tag === 18) {
        return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core12p__diag__tok(p, "syntax", t, "调用缺少 ]", ""));
      }
      return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core12p__diag__tok(p, "syntax", t, "这里应该用 , 分隔实参或用 ] 结束", ""));
    }
    return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4ExprRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0DTP410yangyiding15cairn_2dmeasure3src4core4Expr5ECall(name, args, new _M0TP410yangyiding15cairn_2dmeasure3src4core4Span(name_tok.line, name_tok.col_start, name_tok.col_end)));
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core23is__builtin__func__name(s) {
    return _M0FP410yangyiding15cairn_2dmeasure3src4core13ascii__eq__ci(s, "pi") || (_M0FP410yangyiding15cairn_2dmeasure3src4core13ascii__eq__ci(s, "solve") || (_M0FP410yangyiding15cairn_2dmeasure3src4core13ascii__eq__ci(s, "each") || (_M0FP410yangyiding15cairn_2dmeasure3src4core13ascii__eq__ci(s, "sqrt") || (_M0FP410yangyiding15cairn_2dmeasure3src4core13ascii__eq__ci(s, "sin") || _M0FP410yangyiding15cairn_2dmeasure3src4core13ascii__eq__ci(s, "cos")))));
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core14reserved__kind(s) {
    return _M0FP410yangyiding15cairn_2dmeasure3src4core23is__builtin__func__name(s) ? _M0FP410yangyiding15cairn_2dmeasure3src4core14reserved__kindN6constrS4407 : undefined;
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core20reserved__def__error(p, t, name) {
    const _bind = _M0FP410yangyiding15cairn_2dmeasure3src4core14reserved__kind(name);
    if (_bind === undefined) {
      return undefined;
    } else {
      const _Some = _bind;
      const _kind = _Some;
      const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
      _M0MPB13StringBuilder13write__objectGsE(_string_builder, name);
      const _p = " 是保留的";
      _string_builder.val = `${_string_builder.val}${_p}`;
      _M0MPB13StringBuilder13write__objectGsE(_string_builder, _kind);
      const _p$2 = "名,请换一个名称";
      _string_builder.val = `${_string_builder.val}${_p$2}`;
      return _M0FP410yangyiding15cairn_2dmeasure3src4core12p__diag__tok(p, "syntax", t, _string_builder.val, "");
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core13stmt__is__def(p) {
    const n = p.toks.len;
    let i = p.pos + 1 | 0;
    let depth = 0;
    while (true) {
      if (i < n) {
        const _bind = p.toks;
        const _bind$2 = i;
        if (_bind$2 < 0 || _bind$2 >= _bind.len) {
          $panic();
        }
        const t = _bind.buf[_bind$2];
        const _bind$3 = t.tok;
        let open;
        if (_bind$3.$tag === 10) {
          open = true;
        } else {
          open = false;
        }
        const _bind$4 = t.tok;
        let close;
        if (_bind$4.$tag === 11) {
          close = true;
        } else {
          close = false;
        }
        if (open) {
          depth = depth + 1 | 0;
        } else {
          if (close) {
            depth = depth - 1 | 0;
            if (depth === 0) {
              if ((i + 1 | 0) < n) {
                const _bind$5 = p.toks;
                const _bind$6 = i + 1 | 0;
                if (_bind$6 < 0 || _bind$6 >= _bind$5.len) {
                  $panic();
                }
                const _bind$7 = _bind$5.buf[_bind$6].tok;
                let _tmp;
                if (_bind$7.$tag === 16) {
                  _tmp = true;
                } else {
                  _tmp = false;
                }
                return _tmp;
              }
              return false;
            }
          } else {
            const _bind$5 = t.tok;
            if (_bind$5.$tag === 18) {
              return false;
            }
          }
        }
        i = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return false;
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core10parse__def(p) {
    const nt = _M0FP410yangyiding15cairn_2dmeasure3src4core7p__next(p);
    const _bind = nt.tok;
    let name;
    if (_bind.$tag === 2) {
      const _TIdent = _bind;
      const _n = _TIdent._0;
      const _marker = _TIdent._1;
      if (_marker) {
        return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4StmtRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core12p__diag__tok(p, "syntax", nt, "公式名不能带形参标记", ""));
      }
      const _bind$2 = _M0FP410yangyiding15cairn_2dmeasure3src4core20reserved__def__error(p, nt, _n);
      if (_bind$2 === undefined) {
      } else {
        const _Some = _bind$2;
        const _d = _Some;
        return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4StmtRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
      }
      name = _n;
    } else {
      return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4StmtRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core12p__diag__tok(p, "syntax", nt, "这里需要一个公式名", ""));
    }
    const lb = _M0FP410yangyiding15cairn_2dmeasure3src4core7p__next(p);
    const _bind$2 = lb.tok;
    let _tmp;
    if (_bind$2.$tag === 10) {
      _tmp = true;
    } else {
      _tmp = false;
    }
    if (!_tmp) {
      return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4StmtRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core12p__diag__tok(p, "syntax", lb, "定义缺少参数表 [", ""));
    }
    const params = new _M0TPB5ArrayGsE([], 0);
    while (true) {
      const t = _M0FP410yangyiding15cairn_2dmeasure3src4core7p__peek(p);
      const _bind$3 = t.tok;
      switch (_bind$3.$tag) {
        case 2: {
          const _TIdent = _bind$3;
          const _pn = _TIdent._0;
          const _bind$4 = _M0FP410yangyiding15cairn_2dmeasure3src4core20reserved__def__error(p, t, _pn);
          if (_bind$4 === undefined) {
          } else {
            const _Some = _bind$4;
            const _d = _Some;
            return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4StmtRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
          }
          if (_M0MPC15array5Array8containsGsE(params, _pn)) {
            const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
            const _p = "形参重名:";
            _string_builder.val = `${_string_builder.val}${_p}`;
            _M0MPB13StringBuilder13write__objectGsE(_string_builder, _pn);
            return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4StmtRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core12p__diag__tok(p, "params", t, _string_builder.val, ""));
          }
          _M0FP410yangyiding15cairn_2dmeasure3src4core7p__next(p);
          _M0MPC15array5Array4pushGRPB5ArrayGdEE(params, _pn);
          break;
        }
        case 11: {
          return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4StmtRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core12p__diag__tok(p, "syntax", t, "参数表中缺少参数", ""));
        }
        case 18: {
          return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4StmtRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core12p__diag__tok(p, "syntax", t, "定义缺少 ]", ""));
        }
        default: {
          return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4StmtRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core12p__diag__tok(p, "params", t, "公式的参数必须是变量名,试试 f[x, y]", ""));
        }
      }
      const t2 = _M0FP410yangyiding15cairn_2dmeasure3src4core7p__peek(p);
      const _bind$5 = t2.tok;
      if (_bind$5.$tag === 12) {
        _M0FP410yangyiding15cairn_2dmeasure3src4core7p__next(p);
        continue;
      }
      const _bind$6 = t2.tok;
      if (_bind$6.$tag === 11) {
        _M0FP410yangyiding15cairn_2dmeasure3src4core7p__next(p);
        break;
      }
      return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4StmtRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core12p__diag__tok(p, "syntax", t2, "实参之间用 , 分隔,参数表用 ] 结束", ""));
    }
    const ce = _M0FP410yangyiding15cairn_2dmeasure3src4core7p__next(p);
    const _bind$3 = ce.tok;
    let _tmp$2;
    if (_bind$3.$tag === 16) {
      _tmp$2 = true;
    } else {
      _tmp$2 = false;
    }
    if (!_tmp$2) {
      return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4StmtRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core12p__diag__tok(p, "syntax", ce, "定义缺少 :=", ""));
    }
    const bt = _M0FP410yangyiding15cairn_2dmeasure3src4core7p__peek(p);
    const bt2 = _M0FP410yangyiding15cairn_2dmeasure3src4core8p__peek2(p);
    let body;
    _L: {
      _L$2: {
        const _bind$4 = bt.tok;
        if (_bind$4.$tag === 2) {
          const _bind$5 = bt2.tok;
          if (_bind$5.$tag === 15) {
            const name_tok = _M0FP410yangyiding15cairn_2dmeasure3src4core7p__next(p);
            const _bind$6 = name_tok.tok;
            let lhs;
            if (_bind$6.$tag === 2) {
              const _TIdent = _bind$6;
              const _n = _TIdent._0;
              const _marker = _TIdent._1;
              if (_marker) {
                const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
                const _p = "赋值目标不能带形参标记,试试 ";
                _string_builder.val = `${_string_builder.val}${_p}`;
                _M0MPB13StringBuilder13write__objectGsE(_string_builder, _n);
                return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4StmtRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core12p__diag__tok(p, "syntax", name_tok, _string_builder.val, ""));
              }
              const _bind$7 = _M0FP410yangyiding15cairn_2dmeasure3src4core20reserved__def__error(p, name_tok, _n);
              if (_bind$7 === undefined) {
              } else {
                const _Some = _bind$7;
                const _d = _Some;
                return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4StmtRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
              }
              lhs = _n;
            } else {
              return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4StmtRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core12p__diag__tok(p, "syntax", name_tok, "这里需要一个变量名", ""));
            }
            _M0FP410yangyiding15cairn_2dmeasure3src4core7p__next(p);
            const _bind$7 = _M0FP410yangyiding15cairn_2dmeasure3src4core11parse__expr(p, false);
            if (_bind$7.$tag === 0) {
              const _Err = _bind$7;
              const _d = _Err._0;
              return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4StmtRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
            } else {
              const _Ok = _bind$7;
              const _e = _Ok._0;
              body = new _M0DTP410yangyiding15cairn_2dmeasure3src4core4Stmt7SAssign(lhs, _e, new _M0TP410yangyiding15cairn_2dmeasure3src4core4Span(name_tok.line, name_tok.col_start, name_tok.col_end));
            }
          } else {
            break _L$2;
          }
        } else {
          break _L$2;
        }
        break _L;
      }
      _L$3: {
        const _bind$4 = bt.tok;
        if (_bind$4.$tag === 2) {
          const _bind$5 = bt2.tok;
          if (_bind$5.$tag === 16) {
            return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4StmtRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core12p__diag__tok(p, "syntax", bt, "定义只能出现在顶层", ""));
          } else {
            break _L$3;
          }
        } else {
          break _L$3;
        }
      }
      _L$4: {
        const _bind$4 = bt.tok;
        if (_bind$4.$tag === 2) {
          const _bind$5 = bt2.tok;
          if (_bind$5.$tag === 10) {
            if (_M0FP410yangyiding15cairn_2dmeasure3src4core13stmt__is__def(p)) {
              return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4StmtRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core12p__diag__tok(p, "syntax", bt, "定义只能出现在顶层", ""));
            } else {
              break _L$4;
            }
          } else {
            break _L$4;
          }
        } else {
          break _L$4;
        }
      }
      const _bind$4 = _M0FP410yangyiding15cairn_2dmeasure3src4core11parse__expr(p, false);
      if (_bind$4.$tag === 0) {
        const _Err = _bind$4;
        const _d = _Err._0;
        return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4StmtRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
      } else {
        const _Ok = _bind$4;
        const _e = _Ok._0;
        body = new _M0DTP410yangyiding15cairn_2dmeasure3src4core4Stmt5SExpr(_e);
      }
    }
    return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4StmtRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0DTP410yangyiding15cairn_2dmeasure3src4core4Stmt4SDef(name, params, body, new _M0TP410yangyiding15cairn_2dmeasure3src4core4Span(nt.line, nt.col_start, nt.col_end)));
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core17parse__expr__stmt(p) {
    const _bind = _M0FP410yangyiding15cairn_2dmeasure3src4core11parse__expr(p, false);
    if (_bind.$tag === 0) {
      const _Err = _bind;
      const _d = _Err._0;
      return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4StmtRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
    } else {
      const _Ok = _bind;
      const _e = _Ok._0;
      return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4StmtRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0DTP410yangyiding15cairn_2dmeasure3src4core4Stmt5SExpr(_e));
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core11parse__stmt(p) {
    const t = _M0FP410yangyiding15cairn_2dmeasure3src4core7p__peek(p);
    const _bind = t.tok;
    if (_bind.$tag === 2) {
      const _TIdent = _bind;
      const _name = _TIdent._0;
      const _marker = _TIdent._1;
      const t2 = _M0FP410yangyiding15cairn_2dmeasure3src4core8p__peek2(p);
      const _bind$2 = t2.tok;
      switch (_bind$2.$tag) {
        case 15: {
          if (_marker) {
            const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
            const _p = "赋值目标不能带形参标记,试试 ";
            _string_builder.val = `${_string_builder.val}${_p}`;
            _M0MPB13StringBuilder13write__objectGsE(_string_builder, _name);
            return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4StmtRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core12p__diag__tok(p, "syntax", t, _string_builder.val, ""));
          }
          const _bind$3 = _M0FP410yangyiding15cairn_2dmeasure3src4core20reserved__def__error(p, t, _name);
          if (_bind$3 === undefined) {
          } else {
            const _Some = _bind$3;
            const _d = _Some;
            return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4StmtRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
          }
          _M0FP410yangyiding15cairn_2dmeasure3src4core7p__next(p);
          _M0FP410yangyiding15cairn_2dmeasure3src4core7p__next(p);
          const _bind$4 = _M0FP410yangyiding15cairn_2dmeasure3src4core11parse__expr(p, false);
          if (_bind$4.$tag === 0) {
            const _Err = _bind$4;
            const _d = _Err._0;
            return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4StmtRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
          } else {
            const _Ok = _bind$4;
            const _e = _Ok._0;
            return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4StmtRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0DTP410yangyiding15cairn_2dmeasure3src4core4Stmt7SAssign(_name, _e, new _M0TP410yangyiding15cairn_2dmeasure3src4core4Span(t.line, t.col_start, t.col_end)));
          }
        }
        case 16: {
          return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core4StmtRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core12p__diag__tok(p, "syntax", t2, "定义需要参数表:试试 f[x_] := …", ""));
        }
        case 10: {
          return _M0FP410yangyiding15cairn_2dmeasure3src4core13stmt__is__def(p) ? _M0FP410yangyiding15cairn_2dmeasure3src4core10parse__def(p) : _M0FP410yangyiding15cairn_2dmeasure3src4core17parse__expr__stmt(p);
        }
        default: {
          return _M0FP410yangyiding15cairn_2dmeasure3src4core17parse__expr__stmt(p);
        }
      }
    } else {
      return _M0FP410yangyiding15cairn_2dmeasure3src4core17parse__expr__stmt(p);
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core19parse__cell__source(cell, src) {
    const _bind = _M0FP410yangyiding15cairn_2dmeasure3src4core11lex__source(cell, src);
    if (_bind.$tag === 0) {
      const _Err = _bind;
      const _d = _Err._0;
      return new _M0DTPB6ResultGORP410yangyiding15cairn_2dmeasure3src4core4StmtRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
    } else {
      const _Ok = _bind;
      const _toks = _Ok._0;
      const p = new _M0TP410yangyiding15cairn_2dmeasure3src4core3PSt(_toks, 0, cell, 0);
      const _bind$2 = _M0FP410yangyiding15cairn_2dmeasure3src4core7p__peek(p).tok;
      if (_bind$2.$tag === 18) {
        return new _M0DTPB6ResultGORP410yangyiding15cairn_2dmeasure3src4core4StmtRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(undefined);
      }
      const _bind$3 = _M0FP410yangyiding15cairn_2dmeasure3src4core11parse__stmt(p);
      if (_bind$3.$tag === 0) {
        const _Err = _bind$3;
        const _d = _Err._0;
        return new _M0DTPB6ResultGORP410yangyiding15cairn_2dmeasure3src4core4StmtRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
      } else {
        const _Ok$2 = _bind$3;
        const _s = _Ok$2._0;
        const t = _M0FP410yangyiding15cairn_2dmeasure3src4core7p__peek(p);
        const _bind$4 = t.tok;
        if (_bind$4.$tag === 18) {
          return new _M0DTPB6ResultGORP410yangyiding15cairn_2dmeasure3src4core4StmtRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(_s);
        } else {
          return new _M0DTPB6ResultGORP410yangyiding15cairn_2dmeasure3src4core4StmtRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core12p__diag__tok(p, "syntax", t, "这里有多余的内容(一个单元格只能包含一个语句)", ""));
        }
      }
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core17latex__of__source(cell, source) {
    const _bind = _M0FP410yangyiding15cairn_2dmeasure3src4core19parse__cell__source(cell, source);
    if (_bind.$tag === 0) {
      const _Err = _bind;
      const _d = _Err._0;
      return new _M0DTPB6ResultGsRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
    } else {
      const _Ok = _bind;
      const _x = _Ok._0;
      if (_x === undefined) {
        return _M0FP410yangyiding15cairn_2dmeasure3src4core17latex__of__sourceN6constrS4530;
      } else {
        const _Some = _x;
        const _stmt = _Some;
        return new _M0DTPB6ResultGsRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(_M0FP410yangyiding15cairn_2dmeasure3src4core8lx__stmt(_stmt));
      }
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core12parse__cells(req) {
    const _bind = _M0MPB3Map3getGsRPC14json4JsonE(req, "cells");
    let arr;
    if (_bind === undefined) {
      return _M0FP410yangyiding15cairn_2dmeasure3src4core12parse__cellsN6constrS4541;
    } else {
      const _Some = _bind;
      const _x = _Some;
      if (_x.$tag === 5) {
        const _Array = _x;
        arr = _Array._0;
      } else {
        return _M0FP410yangyiding15cairn_2dmeasure3src4core12parse__cellsN6constrS4540;
      }
    }
    const cells = new _M0TPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core9CellInputE([], 0);
    let i = 0;
    const _bind$2 = arr.len;
    const _bind$3 = arr.buf;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind$2) {
        const item = _bind$3[_];
        if (item.$tag === 6) {
          const _Object = item;
          const _m = _Object._0;
          let id;
          _L: {
            _L$2: {
              const _bind$4 = _M0MPB3Map3getGsRPC14json4JsonE(_m, "id");
              if (_bind$4 === undefined) {
                break _L$2;
              } else {
                const _Some = _bind$4;
                const _x = _Some;
                if (_x.$tag === 4) {
                  const _String = _x;
                  id = _String._0;
                } else {
                  break _L$2;
                }
              }
              break _L;
            }
            return new _M0DTPB6ResultGRPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core9CellInputEsE3Err(`cells[${_M0MPC13int3Int18to__string_2einner(i, 10)}].id 必须是字符串`);
          }
          if (id === "") {
            return new _M0DTPB6ResultGRPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core9CellInputEsE3Err(`cells[${_M0MPC13int3Int18to__string_2einner(i, 10)}].id 不能为空`);
          }
          let source;
          _L$2: {
            _L$3: {
              const _bind$4 = _M0MPB3Map3getGsRPC14json4JsonE(_m, "source");
              if (_bind$4 === undefined) {
                break _L$3;
              } else {
                const _Some = _bind$4;
                const _x = _Some;
                if (_x.$tag === 4) {
                  const _String = _x;
                  source = _String._0;
                } else {
                  break _L$3;
                }
              }
              break _L$2;
            }
            return new _M0DTPB6ResultGRPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core9CellInputEsE3Err(`cells[${_M0MPC13int3Int18to__string_2einner(i, 10)}].source 必须是字符串`);
          }
          _M0MPC15array5Array4pushGRPB5ArrayGdEE(cells, new _M0TP410yangyiding15cairn_2dmeasure3src4core9CellInput(id, source));
        } else {
          return new _M0DTPB6ResultGRPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core9CellInputEsE3Err(`cells[${_M0MPC13int3Int18to__string_2einner(i, 10)}] 必须是对象 {id,source}`);
        }
        i = i + 1 | 0;
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return new _M0DTPB6ResultGRPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core9CellInputEsE2Ok(cells);
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core13handle__latex(req) {
    const _bind = _M0FP410yangyiding15cairn_2dmeasure3src4core15language__error(req, true);
    if (_bind === undefined) {
      const _bind$2 = _M0FP410yangyiding15cairn_2dmeasure3src4core12parse__cells(req);
      if (_bind$2.$tag === 0) {
        const _Err = _bind$2;
        const _msg = _Err._0;
        return _M0FP410yangyiding15cairn_2dmeasure3src4core22errors__only__response(new _M0TPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE([_M0FP410yangyiding15cairn_2dmeasure3src4core10file__diag(_msg, "latex 请求与 run 相同:{\"op\":\"latex\",\"language\":\"0.1\",\"cells\":[...]}")], 1));
      } else {
        const _Ok = _bind$2;
        const _cells = _Ok._0;
        const items = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
        const _bind$3 = _cells.len;
        const _bind$4 = _cells.buf;
        let _tmp = 0;
        while (true) {
          const _ = _tmp;
          if (_ < _bind$3) {
            const c = _bind$4[_];
            const _bind$5 = _M0FP410yangyiding15cairn_2dmeasure3src4core17latex__of__source(c.id, c.source);
            if (_bind$5.$tag === 1) {
              const _Ok$2 = _bind$5;
              const _s = _Ok$2._0;
              _M0MPC15array5Array4pushGRPB5ArrayGdEE(items, _M0FP410yangyiding15cairn_2dmeasure3src4core4jobj(new _M0TPB5ArrayGUsRPC14json4JsonEE([{ _0: "id", _1: _M0FP410yangyiding15cairn_2dmeasure3src4core4jstr(c.id) }, { _0: "latex", _1: _M0FP410yangyiding15cairn_2dmeasure3src4core4jstr(_s) }], 2)));
            } else {
              const _Err = _bind$5;
              const _d = _Err._0;
              _M0MPC15array5Array4pushGRPB5ArrayGdEE(items, _M0FP410yangyiding15cairn_2dmeasure3src4core4jobj(new _M0TPB5ArrayGUsRPC14json4JsonEE([{ _0: "id", _1: _M0FP410yangyiding15cairn_2dmeasure3src4core4jstr(c.id) }, { _0: "error", _1: _M0FP410yangyiding15cairn_2dmeasure3src4core14diag__to__json(_d) }], 2)));
            }
            _tmp = _ + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        return _M0MPC14json4Json17stringify_2einner(_M0FP410yangyiding15cairn_2dmeasure3src4core4jobj(new _M0TPB5ArrayGUsRPC14json4JsonEE([{ _0: "ok", _1: _M0FP410yangyiding15cairn_2dmeasure3src4core5jbool(true) }, { _0: "latex", _1: new _M0DTPC14json4Json5Array(items) }], 2)), false, 0, undefined);
      }
    } else {
      const _Some = _bind;
      const _d = _Some;
      return _M0FP410yangyiding15cairn_2dmeasure3src4core22errors__only__response(new _M0TPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE([_d], 1));
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core11value__kind(v) {
    switch (v.$tag) {
      case 0: {
        return "int";
      }
      case 1: {
        return "real";
      }
      case 2: {
        return "measure";
      }
      case 3: {
        return "sequence";
      }
      default: {
        return "formula";
      }
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core21b__formula__signature(sig) {
    return `${sig.name}[${_M0MPC15array5Array4joinGsE(sig.params, _M0FP410yangyiding15cairn_2dmeasure3src4core21b__formula__signatureN6recordS4590)}]`;
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core16measure__sources(m) {
    const _bind = _M0FP410yangyiding15cairn_2dmeasure3src4core12unit__factor(m.unit);
    let f;
    if (_bind.$tag === 1) {
      const _Ok = _bind;
      f = _Ok._0;
    } else {
      f = 1;
    }
    const entries = _M0MPB3Map9to__arrayGsdE(m.sources);
    _M0MPC15array5Array8sort__byGUisEE(entries, (a, b) => _M0IPC16string6StringPB7Compare7compare(a._0, b._0));
    const out = new _M0TPB5ArrayGUsdEE([], 0);
    const _bind$2 = entries.len;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < _bind$2) {
        if (i < 0 || i >= entries.len) {
          $panic();
        }
        const _bind$3 = entries.buf[i];
        const _id = _bind$3._0;
        const _c = _bind$3._1;
        if (_c !== 0) {
          _M0MPC15array5Array4pushGRPB5ArrayGdEE(out, { _0: _id, _1: _c / f });
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return out;
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core19b__measure__payload(m) {
    const _bind = _M0FP410yangyiding15cairn_2dmeasure3src4core10m__display(m);
    const _center = _bind._0;
    const _sigma = _bind._1;
    const _unit = _bind._2;
    const _bind$2 = [];
    const obj = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
    const _p = undefined;
    _M0MPB3Map3setGsRPC14json4JsonE(obj, "value", new _M0DTPC14json4Json6Number(_center, _p));
    const _p$2 = undefined;
    _M0MPB3Map3setGsRPC14json4JsonE(obj, "uncertainty", new _M0DTPC14json4Json6Number(_sigma, _p$2));
    _M0MPB3Map3setGsRPC14json4JsonE(obj, "unit", new _M0DTPC14json4Json6String(_unit));
    const srcs = _M0FP410yangyiding15cairn_2dmeasure3src4core16measure__sources(m);
    if (srcs.len > 0) {
      const arr = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
      const _bind$3 = srcs.len;
      let _tmp = 0;
      while (true) {
        const i = _tmp;
        if (i < _bind$3) {
          const _bind$4 = [];
          const so = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
          if (i < 0 || i >= srcs.len) {
            $panic();
          }
          const _p$3 = srcs.buf[i]._0;
          _M0MPB3Map3setGsRPC14json4JsonE(so, "id", new _M0DTPC14json4Json6String(_p$3));
          if (i < 0 || i >= srcs.len) {
            $panic();
          }
          const _p$4 = srcs.buf[i]._1;
          const _p$5 = undefined;
          _M0MPB3Map3setGsRPC14json4JsonE(so, "contribution", new _M0DTPC14json4Json6Number(_p$4, _p$5));
          _M0MPC15array5Array4pushGRPB5ArrayGdEE(arr, new _M0DTPC14json4Json6Object(so));
          _tmp = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      _M0MPB3Map3setGsRPC14json4JsonE(obj, "sources", new _M0DTPC14json4Json5Array(arr));
    }
    return obj;
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core14b__typed__json(v) {
    switch (v.$tag) {
      case 0: {
        const _VInt = v;
        const _i = _VInt._0;
        const _bind = [];
        const obj = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind, 0, 0), undefined);
        const _p = "int";
        _M0MPB3Map3setGsRPC14json4JsonE(obj, "kind", new _M0DTPC14json4Json6String(_p));
        const _p$2 = _M0MPC15int645Int6418to__string_2einner(_i, 10);
        _M0MPB3Map3setGsRPC14json4JsonE(obj, "value", new _M0DTPC14json4Json6String(_p$2));
        return new _M0DTPC14json4Json6Object(obj);
      }
      case 1: {
        const _VReal = v;
        const _d = _VReal._0;
        const _bind$2 = [];
        const obj$2 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
        const _p$3 = "real";
        _M0MPB3Map3setGsRPC14json4JsonE(obj$2, "kind", new _M0DTPC14json4Json6String(_p$3));
        const _p$4 = undefined;
        _M0MPB3Map3setGsRPC14json4JsonE(obj$2, "value", new _M0DTPC14json4Json6Number(_d, _p$4));
        return new _M0DTPC14json4Json6Object(obj$2);
      }
      case 2: {
        const _VMeasure = v;
        const _m = _VMeasure._0;
        const obj$3 = _M0FP410yangyiding15cairn_2dmeasure3src4core19b__measure__payload(_m);
        const _p$5 = "measure";
        _M0MPB3Map3setGsRPC14json4JsonE(obj$3, "kind", new _M0DTPC14json4Json6String(_p$5));
        return new _M0DTPC14json4Json6Object(obj$3);
      }
      case 3: {
        const _VSeq = v;
        const _items = _VSeq._0;
        const arr = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
        const _bind$3 = _items.len;
        let _tmp = 0;
        while (true) {
          const i = _tmp;
          if (i < _bind$3) {
            if (i < 0 || i >= _items.len) {
              $panic();
            }
            _M0MPC15array5Array4pushGRPB5ArrayGdEE(arr, _M0FP410yangyiding15cairn_2dmeasure3src4core14b__typed__json(_items.buf[i]));
            _tmp = i + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        const _bind$4 = [];
        const obj$4 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$4, 0, 0), undefined);
        const _p$6 = "sequence";
        _M0MPB3Map3setGsRPC14json4JsonE(obj$4, "kind", new _M0DTPC14json4Json6String(_p$6));
        _M0MPB3Map3setGsRPC14json4JsonE(obj$4, "items", new _M0DTPC14json4Json5Array(arr));
        return new _M0DTPC14json4Json6Object(obj$4);
      }
      default: {
        const _VFormula = v;
        const _sig = _VFormula._0;
        const _bind$5 = [];
        const obj$5 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$5, 0, 0), undefined);
        const _p$7 = "formula";
        _M0MPB3Map3setGsRPC14json4JsonE(obj$5, "kind", new _M0DTPC14json4Json6String(_p$7));
        const _p$8 = _M0FP410yangyiding15cairn_2dmeasure3src4core21b__formula__signature(_sig);
        _M0MPB3Map3setGsRPC14json4JsonE(obj$5, "signature", new _M0DTPC14json4Json6String(_p$8));
        return new _M0DTPC14json4Json6Object(obj$5);
      }
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core15value__to__json(v) {
    switch (v.$tag) {
      case 0: {
        const _VInt = v;
        const _i = _VInt._0;
        const _p = _M0MPC15int645Int6418to__string_2einner(_i, 10);
        return new _M0DTPC14json4Json6String(_p);
      }
      case 1: {
        const _VReal = v;
        const _d = _VReal._0;
        const _p$2 = undefined;
        return new _M0DTPC14json4Json6Number(_d, _p$2);
      }
      case 2: {
        const _VMeasure = v;
        const _m = _VMeasure._0;
        const _p$3 = _M0FP410yangyiding15cairn_2dmeasure3src4core19b__measure__payload(_m);
        return new _M0DTPC14json4Json6Object(_p$3);
      }
      case 3: {
        const _VSeq = v;
        const _items = _VSeq._0;
        const arr = new _M0TPB5ArrayGRPC14json4JsonE([], 0);
        const _bind = _items.len;
        let _tmp = 0;
        while (true) {
          const i = _tmp;
          if (i < _bind) {
            if (i < 0 || i >= _items.len) {
              $panic();
            }
            _M0MPC15array5Array4pushGRPB5ArrayGdEE(arr, _M0FP410yangyiding15cairn_2dmeasure3src4core14b__typed__json(_items.buf[i]));
            _tmp = i + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        const _bind$2 = [];
        const obj = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$2, 0, 0), undefined);
        _M0MPB3Map3setGsRPC14json4JsonE(obj, "items", new _M0DTPC14json4Json5Array(arr));
        return new _M0DTPC14json4Json6Object(obj);
      }
      default: {
        const _VFormula = v;
        const _sig = _VFormula._0;
        const _bind$3 = [];
        const obj$2 = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
        const _p$4 = _M0FP410yangyiding15cairn_2dmeasure3src4core21b__formula__signature(_sig);
        _M0MPB3Map3setGsRPC14json4JsonE(obj$2, "signature", new _M0DTPC14json4Json6String(_p$4));
        return new _M0DTPC14json4Json6Object(obj$2);
      }
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core22cell__result__to__json(r) {
    const kind = _M0FP410yangyiding15cairn_2dmeasure3src4core11value__kind(r.value);
    _L: {
      const _bind = r.value;
      switch (_bind.$tag) {
        case 0: {
          break _L;
        }
        case 1: {
          break _L;
        }
        default: {
          const _bind$2 = _M0FP410yangyiding15cairn_2dmeasure3src4core15value__to__json(r.value);
          if (_bind$2.$tag === 6) {
            const _Object = _bind$2;
            const _m = _Object._0;
            const _bind$3 = [];
            const out = _M0MPB3Map3MapGsRPC14json4JsonE(new _M0TPB9ArrayViewGUsRPC14json4JsonEE(_bind$3, 0, 0), undefined);
            const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(_m);
            while (true) {
              const _bind$4 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
              if (_bind$4 === undefined) {
                break;
              } else {
                const _Some = _bind$4;
                const _x = _Some;
                const _k = _x._0;
                const _v = _x._1;
                _M0MPB3Map3setGsRPC14json4JsonE(out, _k, _v);
                continue;
              }
            }
            _M0MPB3Map3setGsRPC14json4JsonE(out, "id", _M0FP410yangyiding15cairn_2dmeasure3src4core4jstr(r.id));
            _M0MPB3Map3setGsRPC14json4JsonE(out, "kind", _M0FP410yangyiding15cairn_2dmeasure3src4core4jstr(kind));
            return new _M0DTPC14json4Json6Object(out);
          } else {
            return _M0FP410yangyiding15cairn_2dmeasure3src4core4jobj(new _M0TPB5ArrayGUsRPC14json4JsonEE([{ _0: "id", _1: _M0FP410yangyiding15cairn_2dmeasure3src4core4jstr(r.id) }, { _0: "kind", _1: _M0FP410yangyiding15cairn_2dmeasure3src4core4jstr(kind) }], 2));
          }
        }
      }
    }
    return _M0FP410yangyiding15cairn_2dmeasure3src4core4jobj(new _M0TPB5ArrayGUsRPC14json4JsonEE([{ _0: "id", _1: _M0FP410yangyiding15cairn_2dmeasure3src4core4jstr(r.id) }, { _0: "kind", _1: _M0FP410yangyiding15cairn_2dmeasure3src4core4jstr(kind) }, { _0: "value", _1: _M0FP410yangyiding15cairn_2dmeasure3src4core15value__to__json(r.value) }], 3));
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, code, span, message, hint) {
    return new _M0TP410yangyiding15cairn_2dmeasure3src4core10Diagnostic(code, ctx.cell, span.line, span.col_start, span.col_end, message, hint);
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core9d__finite(d) {
    return d >= _M0FPB18double__min__value && d <= _M0FPB18double__max__value && !(d !== d);
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core6d__exp(x) {
    if (x > 709) {
      return Infinity;
    }
    if (x < -745) {
      return 0;
    }
    const kf = x / 0.69314718055994529;
    const ki = $i64_trunc_f64(kf);
    const r = x - $f64_convert_i64(BigInt.asIntN(64, ki)) * 0.69314718055994529;
    let term = 1;
    let sum = 1;
    let n = 1;
    while (true) {
      if (n <= 30) {
        term = term * r / (n + 0);
        sum = sum + term;
        const _p = term;
        if ((_p < 0 ? -_p : _p) < 1e-018) {
          break;
        }
        n = n + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    let e = sum;
    let kk = ki;
    while (true) {
      if (BigInt.asIntN(64, kk) > BigInt.asIntN(64, 0n)) {
        e = e * 2;
        kk = BigInt.asUintN(64, kk - 1n);
        continue;
      } else {
        break;
      }
    }
    while (true) {
      if (BigInt.asIntN(64, kk) < BigInt.asIntN(64, 0n)) {
        e = e / 2;
        kk = BigInt.asUintN(64, kk + 1n);
        continue;
      } else {
        break;
      }
    }
    return e;
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core5d__ln(x) {
    let m = x;
    let k = 0n;
    while (true) {
      if (m >= 2) {
        m = m / 2;
        k = BigInt.asUintN(64, k + 1n);
        continue;
      } else {
        break;
      }
    }
    while (true) {
      if (m < 1) {
        m = m * 2;
        k = BigInt.asUintN(64, k - 1n);
        continue;
      } else {
        break;
      }
    }
    const z = (m - 1) / (m + 1);
    const z2 = z * z;
    let term = z;
    let sum = 0;
    let n = 1;
    while (true) {
      if (n <= 60) {
        sum = sum + term / (n + 0);
        term = term * z2;
        const _p = term;
        if ((_p < 0 ? -_p : _p) < 1e-018) {
          break;
        }
        n = n + 2 | 0;
        continue;
      } else {
        break;
      }
    }
    return 2 * sum + $f64_convert_i64(BigInt.asIntN(64, k)) * 0.69314718055994529;
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core6d__pow(a, b) {
    if (a === 0) {
      if (b > 0) {
        return _M0FP410yangyiding15cairn_2dmeasure3src4core6d__powN6constrS4709;
      }
      if (b === 0) {
        return _M0FP410yangyiding15cairn_2dmeasure3src4core6d__powN6constrS4710;
      }
      return _M0FP410yangyiding15cairn_2dmeasure3src4core6d__powN6constrS4711;
    }
    if (b === 0) {
      return _M0FP410yangyiding15cairn_2dmeasure3src4core6d__powN6constrS4712;
    }
    if (a > 0) {
      const bi = (b < 0 ? -b : b) <= 1e+015 ? $i64_trunc_f64(b) : 0n;
      if ($f64_convert_i64(BigInt.asIntN(64, bi)) === b && (b < 0 ? -b : b) <= 1024) {
        let result = 1;
        let base = a;
        let k = BigInt.asIntN(64, bi) < BigInt.asIntN(64, 0n) ? BigInt.asUintN(64, -bi) : bi;
        while (true) {
          if (BigInt.asIntN(64, k) > BigInt.asIntN(64, 0n)) {
            const _tmp = k;
            if (2n === 0n) {
              $panic();
            }
            if (BigInt.asUintN(64, BigInt.asUintN(64, BigInt.asIntN(64, _tmp) % BigInt.asIntN(64, 2n))) === BigInt.asUintN(64, 1n)) {
              result = result * base;
            }
            const _tmp$2 = k;
            if (2n === 0n) {
              $panic();
            }
            k = BigInt.asUintN(64, BigInt.asIntN(64, _tmp$2) / BigInt.asIntN(64, 2n));
            if (BigInt.asIntN(64, k) > BigInt.asIntN(64, 0n)) {
              base = base * base;
            }
            continue;
          } else {
            break;
          }
        }
        if (BigInt.asIntN(64, bi) < BigInt.asIntN(64, 0n)) {
          result = 1 / result;
        }
        return new _M0DTPB6ResultGdsE2Ok(result);
      }
      return new _M0DTPB6ResultGdsE2Ok(_M0FP410yangyiding15cairn_2dmeasure3src4core6d__exp(b * _M0FP410yangyiding15cairn_2dmeasure3src4core5d__ln(a)));
    } else {
      const bi = $i64_trunc_f64(b);
      if ($f64_convert_i64(BigInt.asIntN(64, bi)) === b && (b < 0 ? -b : b) <= 1024) {
        const _bind = _M0FP410yangyiding15cairn_2dmeasure3src4core6d__pow(-a, b);
        if (_bind.$tag === 0) {
          const _Err = _bind;
          const _s = _Err._0;
          return new _M0DTPB6ResultGdsE3Err(_s);
        } else {
          const _Ok = _bind;
          const _v = _Ok._0;
          if (2n === 0n) {
            $panic();
          }
          if (BigInt.asUintN(64, BigInt.asUintN(64, BigInt.asIntN(64, bi) % BigInt.asIntN(64, 2n))) !== BigInt.asUintN(64, 0n)) {
            return new _M0DTPB6ResultGdsE2Ok(-_v);
          } else {
            return new _M0DTPB6ResultGdsE2Ok(_v);
          }
        }
      } else {
        return _M0FP410yangyiding15cairn_2dmeasure3src4core6d__powN6constrS4713;
      }
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core13i64__add__ovf(a, b) {
    return BigInt.asIntN(64, b) > BigInt.asIntN(64, 0n) && BigInt.asIntN(64, a) > BigInt.asIntN(64, BigInt.asUintN(64, _M0FP410yangyiding15cairn_2dmeasure3src4core13i64__add__ovfN2mxS4727 - b)) || BigInt.asIntN(64, b) < BigInt.asIntN(64, 0n) && BigInt.asIntN(64, a) < BigInt.asIntN(64, BigInt.asUintN(64, _M0FP410yangyiding15cairn_2dmeasure3src4core13i64__add__ovfN2mnS4728 - b));
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core13i64__mul__ovf(a, b) {
    if (BigInt.asUintN(64, a) === BigInt.asUintN(64, 0n) || BigInt.asUintN(64, b) === BigInt.asUintN(64, 0n)) {
      return false;
    }
    if (BigInt.asUintN(64, a) === BigInt.asUintN(64, _M0FP410yangyiding15cairn_2dmeasure3src4core13i64__mul__ovfN2mnS4731) || BigInt.asUintN(64, b) === BigInt.asUintN(64, _M0FP410yangyiding15cairn_2dmeasure3src4core13i64__mul__ovfN2mnS4731)) {
      if (BigInt.asUintN(64, a) === BigInt.asUintN(64, _M0FP410yangyiding15cairn_2dmeasure3src4core13i64__mul__ovfN2mnS4731) && BigInt.asUintN(64, b) === BigInt.asUintN(64, _M0FP410yangyiding15cairn_2dmeasure3src4core13i64__mul__ovfN2mnS4731)) {
        return true;
      }
      return !(BigInt.asUintN(64, a) === BigInt.asUintN(64, 1n) || BigInt.asUintN(64, b) === BigInt.asUintN(64, 1n));
    }
    const aa = BigInt.asIntN(64, a) < BigInt.asIntN(64, 0n) ? BigInt.asUintN(64, -a) : a;
    const bb = BigInt.asIntN(64, b) < BigInt.asIntN(64, 0n) ? BigInt.asUintN(64, -b) : b;
    const same = BigInt.asIntN(64, a) < BigInt.asIntN(64, 0n) === BigInt.asIntN(64, b) < BigInt.asIntN(64, 0n);
    if (same) {
      if (bb === 0n) {
        $panic();
      }
      return BigInt.asIntN(64, aa) > BigInt.asIntN(64, BigInt.asUintN(64, BigInt.asIntN(64, _M0FP410yangyiding15cairn_2dmeasure3src4core13i64__mul__ovfN2mxS4732) / BigInt.asIntN(64, bb)));
    } else {
      if (bb === 0n) {
        $panic();
      }
      const q = BigInt.asUintN(64, BigInt.asIntN(64, _M0FP410yangyiding15cairn_2dmeasure3src4core13i64__mul__ovfN2mxS4732) / BigInt.asIntN(64, bb));
      if (bb === 0n) {
        $panic();
      }
      const r = BigInt.asUintN(64, BigInt.asIntN(64, _M0FP410yangyiding15cairn_2dmeasure3src4core13i64__mul__ovfN2mxS4732) % BigInt.asIntN(64, bb));
      const lim = BigInt.asUintN(64, r) === BigInt.asUintN(64, BigInt.asUintN(64, bb - 1n)) ? BigInt.asUintN(64, q + 1n) : q;
      return BigInt.asIntN(64, aa) > BigInt.asIntN(64, lim);
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core8i64__pow(base, n) {
    if (BigInt.asIntN(64, n) < BigInt.asIntN(64, 0n)) {
      return _M0FP410yangyiding15cairn_2dmeasure3src4core8i64__powN6constrS4741;
    }
    let result = 1n;
    let b = base;
    let k = n;
    while (true) {
      if (BigInt.asIntN(64, k) > BigInt.asIntN(64, 0n)) {
        const _tmp = k;
        if (2n === 0n) {
          $panic();
        }
        if (BigInt.asUintN(64, BigInt.asUintN(64, BigInt.asIntN(64, _tmp) % BigInt.asIntN(64, 2n))) === BigInt.asUintN(64, 1n)) {
          if (_M0FP410yangyiding15cairn_2dmeasure3src4core13i64__mul__ovf(result, b)) {
            return _M0FP410yangyiding15cairn_2dmeasure3src4core8i64__powN6constrS4742;
          }
          result = BigInt.asUintN(64, result * b);
        }
        const _tmp$2 = k;
        if (2n === 0n) {
          $panic();
        }
        k = BigInt.asUintN(64, BigInt.asIntN(64, _tmp$2) / BigInt.asIntN(64, 2n));
        if (BigInt.asIntN(64, k) > BigInt.asIntN(64, 0n)) {
          if (_M0FP410yangyiding15cairn_2dmeasure3src4core13i64__mul__ovf(b, b)) {
            return _M0FP410yangyiding15cairn_2dmeasure3src4core8i64__powN6constrS4743;
          }
          b = BigInt.asUintN(64, b * b);
        }
        continue;
      } else {
        break;
      }
    }
    return new _M0DTPB6ResultGlsE2Ok(result);
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core13i64__sub__ovf(a, b) {
    return BigInt.asIntN(64, b) < BigInt.asIntN(64, 0n) && BigInt.asIntN(64, a) > BigInt.asIntN(64, BigInt.asUintN(64, _M0FP410yangyiding15cairn_2dmeasure3src4core13i64__sub__ovfN2mxS4750 + b)) || BigInt.asIntN(64, b) > BigInt.asIntN(64, 0n) && BigInt.asIntN(64, a) < BigInt.asIntN(64, BigInt.asUintN(64, _M0FP410yangyiding15cairn_2dmeasure3src4core13i64__sub__ovfN2mnS4751 + b));
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core22b__drop__zero__sources(sources) {
    const keys = new _M0TPB5ArrayGsE([], 0);
    const _it = _M0MPB3Map4iterGsdE(sources);
    while (true) {
      const _bind = _M0MPB4Iter4nextGUsRPC14json4JsonEE(_it);
      if (_bind === undefined) {
        break;
      } else {
        const _Some = _bind;
        const _x = _Some;
        const _k = _x._0;
        const _v = _x._1;
        if (_v === 0) {
          _M0MPC15array5Array4pushGRPB5ArrayGdEE(keys, _k);
        }
        continue;
      }
    }
    const _bind = keys.len;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < _bind) {
        if (i < 0 || i >= keys.len) {
          $panic();
        }
        _M0MPB3Map6removeGsdE(sources, keys.buf[i]);
        _tmp = i + 1 | 0;
        continue;
      } else {
        return;
      }
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core17b__sources__sigma(sources) {
    let mx = 0;
    const _it = _M0MPB3Map4iterGsdE(sources);
    while (true) {
      const _bind = _M0MPB4Iter4nextGUsRPC14json4JsonEE(_it);
      if (_bind === undefined) {
        break;
      } else {
        const _Some = _bind;
        const _x = _Some;
        const _v = _x._1;
        const av = Math.abs(_v);
        if (av > mx) {
          mx = av;
        }
        continue;
      }
    }
    if (mx === 0) {
      return 0;
    }
    let s = 0;
    const _it$2 = _M0MPB3Map4iterGsdE(sources);
    while (true) {
      const _bind = _M0MPB4Iter4nextGUsRPC14json4JsonEE(_it$2);
      if (_bind === undefined) {
        break;
      } else {
        const _Some = _bind;
        const _x = _Some;
        const _v = _x._1;
        const t = _v / mx;
        s = s + t * t;
        continue;
      }
    }
    return mx * Math.sqrt(s);
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core11b__add__sub(a, b, sign) {
    const _bind = _M0FP410yangyiding15cairn_2dmeasure3src4core14unit__dim__key(a.unit);
    let da;
    if (_bind.$tag === 0) {
      const _Err = _bind;
      const _e = _Err._0;
      return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasuresE3Err(_e);
    } else {
      const _Ok = _bind;
      da = _Ok._0;
    }
    const _bind$2 = _M0FP410yangyiding15cairn_2dmeasure3src4core14unit__dim__key(b.unit);
    let db;
    if (_bind$2.$tag === 0) {
      const _Err = _bind$2;
      const _e = _Err._0;
      return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasuresE3Err(_e);
    } else {
      const _Ok = _bind$2;
      db = _Ok._0;
    }
    if (!(da === db)) {
      return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasuresE3Err(`量纲不一致:${_M0FP410yangyiding15cairn_2dmeasure3src4core14b__unit__label(a.unit)} 与 ${_M0FP410yangyiding15cairn_2dmeasure3src4core14b__unit__label(b.unit)} 不能相加减`);
    }
    const center = a.center_canonical + sign * b.center_canonical;
    if (!(center >= _M0FPB18double__min__value && center <= _M0FPB18double__max__value)) {
      return _M0FP410yangyiding15cairn_2dmeasure3src4core11b__add__subN6constrS4783;
    }
    const _bind$3 = [];
    const src = _M0MPB3Map3MapGsdE(new _M0TPB9ArrayViewGUsdEE(_bind$3, 0, 0), undefined);
    const _it = _M0MPB3Map4iterGsdE(a.sources);
    while (true) {
      const _bind$4 = _M0MPB4Iter4nextGUsRPC14json4JsonEE(_it);
      if (_bind$4 === undefined) {
        break;
      } else {
        const _Some = _bind$4;
        const _x = _Some;
        const _k = _x._0;
        const _v = _x._1;
        _M0MPB3Map3setGsdE(src, _k, _v);
        continue;
      }
    }
    const _it$2 = _M0MPB3Map4iterGsdE(b.sources);
    while (true) {
      const _bind$4 = _M0MPB4Iter4nextGUsRPC14json4JsonEE(_it$2);
      if (_bind$4 === undefined) {
        break;
      } else {
        const _Some = _bind$4;
        const _x = _Some;
        const _k = _x._0;
        const _v = _x._1;
        const add = sign * _v;
        const _bind$5 = _M0MPB3Map3getGsdE(src, _k);
        if (_bind$5.$tag === 1) {
          const _Some$2 = _bind$5;
          const _old = _Some$2._0;
          _M0MPB3Map3setGsdE(src, _k, _old + add);
        } else {
          _M0MPB3Map3setGsdE(src, _k, add);
        }
        continue;
      }
    }
    _M0FP410yangyiding15cairn_2dmeasure3src4core22b__drop__zero__sources(src);
    const sigma = _M0FP410yangyiding15cairn_2dmeasure3src4core17b__sources__sigma(src);
    if (!(sigma >= _M0FPB18double__min__value && sigma <= _M0FPB18double__max__value)) {
      return _M0FP410yangyiding15cairn_2dmeasure3src4core11b__add__subN6constrS4784;
    }
    return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasuresE2Ok(new _M0TP410yangyiding15cairn_2dmeasure3src4core7Measure(center, sigma, _M0FP410yangyiding15cairn_2dmeasure3src4core26b__fold__if__dimensionless(_M0MPC15array5Array4copyGRP410yangyiding15cairn_2dmeasure3src4core8UnitAtomE(a.unit)), src));
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core6m__add(a, b) {
    return _M0FP410yangyiding15cairn_2dmeasure3src4core11b__add__sub(a, b, 1);
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core17b__combine__atoms(a, b, sign) {
    const list = new _M0TPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core8UnitAtomE([], 0);
    const _bind = a.len;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < _bind) {
        if (i < 0 || i >= a.len) {
          $panic();
        }
        _M0MPC15array5Array4pushGRPB5ArrayGdEE(list, a.buf[i]);
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    const s64 = BigInt.asUintN(64, BigInt(sign));
    const _bind$2 = b.len;
    let _tmp$2 = 0;
    while (true) {
      const i = _tmp$2;
      if (i < _bind$2) {
        if (i < 0 || i >= b.len) {
          $panic();
        }
        const at = b.buf[i];
        _M0MPC15array5Array4pushGRPB5ArrayGdEE(list, new _M0TP410yangyiding15cairn_2dmeasure3src4core8UnitAtom(at.name, Number(BigInt.asIntN(32, BigInt.asUintN(64, BigInt.asUintN(64, BigInt(at.power)) * s64))) | 0));
        _tmp$2 = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return _M0FP410yangyiding15cairn_2dmeasure3src4core19b__normalize__atoms(list);
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core6m__div(a, b) {
    const b0 = b.center_canonical;
    if (b0 === 0) {
      return _M0FP410yangyiding15cairn_2dmeasure3src4core6m__divN6constrS4834;
    }
    const a0 = a.center_canonical;
    const center = a0 / b0;
    if (!(center >= _M0FPB18double__min__value && center <= _M0FPB18double__max__value)) {
      return _M0FP410yangyiding15cairn_2dmeasure3src4core6m__divN6constrS4835;
    }
    const inv = 1 / b0;
    if (!(inv >= _M0FPB18double__min__value && inv <= _M0FPB18double__max__value)) {
      return _M0FP410yangyiding15cairn_2dmeasure3src4core6m__divN6constrS4836;
    }
    const _bind = [];
    const src = _M0MPB3Map3MapGsdE(new _M0TPB9ArrayViewGUsdEE(_bind, 0, 0), undefined);
    const _it = _M0MPB3Map4iterGsdE(a.sources);
    while (true) {
      const _bind$2 = _M0MPB4Iter4nextGUsRPC14json4JsonEE(_it);
      if (_bind$2 === undefined) {
        break;
      } else {
        const _Some = _bind$2;
        const _x = _Some;
        const _k = _x._0;
        const _v = _x._1;
        _M0MPB3Map3setGsdE(src, _k, _v * inv);
        continue;
      }
    }
    const coef_b = -a0 * inv * inv;
    const _it$2 = _M0MPB3Map4iterGsdE(b.sources);
    while (true) {
      const _bind$2 = _M0MPB4Iter4nextGUsRPC14json4JsonEE(_it$2);
      if (_bind$2 === undefined) {
        break;
      } else {
        const _Some = _bind$2;
        const _x = _Some;
        const _k = _x._0;
        const _v = _x._1;
        const add = _v * coef_b;
        const _bind$3 = _M0MPB3Map3getGsdE(src, _k);
        if (_bind$3.$tag === 1) {
          const _Some$2 = _bind$3;
          const _old = _Some$2._0;
          _M0MPB3Map3setGsdE(src, _k, _old + add);
        } else {
          _M0MPB3Map3setGsdE(src, _k, add);
        }
        continue;
      }
    }
    _M0FP410yangyiding15cairn_2dmeasure3src4core22b__drop__zero__sources(src);
    const sigma = _M0FP410yangyiding15cairn_2dmeasure3src4core17b__sources__sigma(src);
    if (!(sigma >= _M0FPB18double__min__value && sigma <= _M0FPB18double__max__value)) {
      return _M0FP410yangyiding15cairn_2dmeasure3src4core6m__divN6constrS4837;
    }
    return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasuresE2Ok(new _M0TP410yangyiding15cairn_2dmeasure3src4core7Measure(center, sigma, _M0FP410yangyiding15cairn_2dmeasure3src4core26b__fold__if__dimensionless(_M0FP410yangyiding15cairn_2dmeasure3src4core17b__combine__atoms(a.unit, b.unit, -1)), src));
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core6m__mul(a, b) {
    const a0 = a.center_canonical;
    const b0 = b.center_canonical;
    const center = a0 * b0;
    const _bind = [];
    const src = _M0MPB3Map3MapGsdE(new _M0TPB9ArrayViewGUsdEE(_bind, 0, 0), undefined);
    const _it = _M0MPB3Map4iterGsdE(a.sources);
    while (true) {
      const _bind$2 = _M0MPB4Iter4nextGUsRPC14json4JsonEE(_it);
      if (_bind$2 === undefined) {
        break;
      } else {
        const _Some = _bind$2;
        const _x = _Some;
        const _k = _x._0;
        const _v = _x._1;
        _M0MPB3Map3setGsdE(src, _k, _v * b0);
        continue;
      }
    }
    const _it$2 = _M0MPB3Map4iterGsdE(b.sources);
    while (true) {
      const _bind$2 = _M0MPB4Iter4nextGUsRPC14json4JsonEE(_it$2);
      if (_bind$2 === undefined) {
        break;
      } else {
        const _Some = _bind$2;
        const _x = _Some;
        const _k = _x._0;
        const _v = _x._1;
        const add = _v * a0;
        const _bind$3 = _M0MPB3Map3getGsdE(src, _k);
        if (_bind$3.$tag === 1) {
          const _Some$2 = _bind$3;
          const _old = _Some$2._0;
          _M0MPB3Map3setGsdE(src, _k, _old + add);
        } else {
          _M0MPB3Map3setGsdE(src, _k, add);
        }
        continue;
      }
    }
    _M0FP410yangyiding15cairn_2dmeasure3src4core22b__drop__zero__sources(src);
    return new _M0TP410yangyiding15cairn_2dmeasure3src4core7Measure(center, _M0FP410yangyiding15cairn_2dmeasure3src4core17b__sources__sigma(src), _M0FP410yangyiding15cairn_2dmeasure3src4core26b__fold__if__dimensionless(_M0FP410yangyiding15cairn_2dmeasure3src4core17b__combine__atoms(a.unit, b.unit, 1)), src);
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core11m__pow__int(a, n) {
    if (n === 0) {
      const _bind = [];
      const empty = _M0MPB3Map3MapGsdE(new _M0TPB9ArrayViewGUsdEE(_bind, 0, 0), undefined);
      return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasuresE2Ok(new _M0TP410yangyiding15cairn_2dmeasure3src4core7Measure(1, 0, new _M0TPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core8UnitAtomE([], 0), empty));
    }
    const a0 = a.center_canonical;
    if (n < 0 && a0 === 0) {
      return _M0FP410yangyiding15cairn_2dmeasure3src4core11m__pow__intN6constrS4891;
    }
    const _bind = _M0FP410yangyiding15cairn_2dmeasure3src4core23b__pow__double__checked(a0, n);
    let center;
    if (_bind.$tag === 1) {
      const _Some = _bind;
      center = _Some._0;
    } else {
      return _M0FP410yangyiding15cairn_2dmeasure3src4core11m__pow__intN6constrS4892;
    }
    if (!(center >= _M0FPB18double__min__value && center <= _M0FPB18double__max__value)) {
      return _M0FP410yangyiding15cairn_2dmeasure3src4core11m__pow__intN6constrS4893;
    }
    const deriv = a0 === 0 ? (n === 1 ? 1 : 0) : (n + 0) * center / a0;
    const _bind$2 = [];
    const src = _M0MPB3Map3MapGsdE(new _M0TPB9ArrayViewGUsdEE(_bind$2, 0, 0), undefined);
    const _it = _M0MPB3Map4iterGsdE(a.sources);
    while (true) {
      const _bind$3 = _M0MPB4Iter4nextGUsRPC14json4JsonEE(_it);
      if (_bind$3 === undefined) {
        break;
      } else {
        const _Some = _bind$3;
        const _x = _Some;
        const _k = _x._0;
        const _v = _x._1;
        const c = _v * deriv;
        if (c !== 0) {
          _M0MPB3Map3setGsdE(src, _k, c);
        }
        continue;
      }
    }
    const sigma = _M0FP410yangyiding15cairn_2dmeasure3src4core17b__sources__sigma(src);
    if (!(sigma >= _M0FPB18double__min__value && sigma <= _M0FPB18double__max__value)) {
      return _M0FP410yangyiding15cairn_2dmeasure3src4core11m__pow__intN6constrS4894;
    }
    const unit = new _M0TPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core8UnitAtomE([], 0);
    const _bind$3 = a.unit.len;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < _bind$3) {
        const _bind$4 = a.unit;
        if (i < 0 || i >= _bind$4.len) {
          $panic();
        }
        const at = _bind$4.buf[i];
        const p64 = BigInt.asUintN(64, BigInt.asUintN(64, BigInt(at.power)) * BigInt.asUintN(64, BigInt(n)));
        if (BigInt.asIntN(64, p64) > BigInt.asIntN(64, 2147483647n) || BigInt.asIntN(64, p64) < BigInt.asIntN(64, 18446744071562067969n)) {
          return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasuresE3Err(`单位指数溢出:${_M0FP410yangyiding15cairn_2dmeasure3src4core14b__unit__label(a.unit)}^${_M0MPC13int3Int18to__string_2einner(n, 10)}`);
        }
        if (BigInt.asUintN(64, p64) !== BigInt.asUintN(64, 0n)) {
          _M0MPC15array5Array4pushGRPB5ArrayGdEE(unit, new _M0TP410yangyiding15cairn_2dmeasure3src4core8UnitAtom(at.name, Number(BigInt.asIntN(32, p64)) | 0));
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasuresE2Ok(new _M0TP410yangyiding15cairn_2dmeasure3src4core7Measure(center, sigma, _M0FP410yangyiding15cairn_2dmeasure3src4core26b__fold__if__dimensionless(unit), src));
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core6m__sub(a, b) {
    return _M0FP410yangyiding15cairn_2dmeasure3src4core11b__add__sub(a, b, -1);
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core20measure__make__plain(center, atoms, source) {
    return _M0FP410yangyiding15cairn_2dmeasure3src4core13measure__make(center, 0, atoms, source);
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core19scalar__as__measure(ctx, v, span) {
    let d;
    switch (v.$tag) {
      case 0: {
        const _VInt = v;
        const _i = _VInt._0;
        d = $f64_convert_i64(BigInt.asIntN(64, _i));
        break;
      }
      case 1: {
        const _VReal = v;
        d = _VReal._0;
        break;
      }
      default: {
        d = 0;
      }
    }
    const _bind = _M0FP410yangyiding15cairn_2dmeasure3src4core20measure__make__plain(d, new _M0TPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core8UnitAtomE([], 0), "");
    if (_bind.$tag === 1) {
      const _Ok = _bind;
      const _m = _Ok._0;
      return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasureRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(_m);
    } else {
      const _Err = _bind;
      const _s = _Err._0;
      return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasureRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "dimension", span, _s, ""));
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core14measure__binop(ctx, op, a, b, span) {
    if (op === "^") {
      let m;
      if (a.$tag === 2) {
        const _VMeasure = a;
        m = _VMeasure._0;
      } else {
        return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "domain", span, "测量量只能作为整数次幂的底数", ""));
      }
      let n;
      switch (b.$tag) {
        case 0: {
          const _VInt = b;
          const _i = _VInt._0;
          n = Number(BigInt.asIntN(32, _i)) | 0;
          break;
        }
        case 1: {
          const _VReal = b;
          const _d = _VReal._0;
          if ((_d < 0 ? -_d : _d) <= 1e+015 && _d === $f64_convert_i64(BigInt.asIntN(64, $i64_trunc_f64(_d)))) {
            n = Number(BigInt.asIntN(32, $i64_trunc_f64(_d))) | 0;
          } else {
            return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "domain", span, "测量量只支持整数次幂", "试试 m^2"));
          }
          break;
        }
        default: {
          return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "domain", span, "测量量只支持整数次幂", "试试 m^2"));
        }
      }
      const _bind = _M0FP410yangyiding15cairn_2dmeasure3src4core11m__pow__int(m, n);
      if (_bind.$tag === 0) {
        const _Err = _bind;
        const _s = _Err._0;
        return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "dimension", span, _s, ""));
      } else {
        const _Ok = _bind;
        const _m2 = _Ok._0;
        return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0DTP410yangyiding15cairn_2dmeasure3src4core5Value8VMeasure(_m2));
      }
    } else {
      let ma;
      _L: {
        _L$2: {
          switch (a.$tag) {
            case 2: {
              const _VMeasure = a;
              const _m = _VMeasure._0;
              ma = new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasureRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(_m);
              break;
            }
            case 0: {
              break _L$2;
            }
            case 1: {
              break _L$2;
            }
            default: {
              ma = new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasureRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "params", span, "这个运算不支持该类型的值", ""));
            }
          }
          break _L;
        }
        ma = _M0FP410yangyiding15cairn_2dmeasure3src4core19scalar__as__measure(ctx, a, span);
      }
      let mb;
      _L$2: {
        _L$3: {
          switch (b.$tag) {
            case 2: {
              const _VMeasure = b;
              const _m = _VMeasure._0;
              mb = new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasureRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(_m);
              break;
            }
            case 0: {
              break _L$3;
            }
            case 1: {
              break _L$3;
            }
            default: {
              mb = new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasureRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "params", span, "这个运算不支持该类型的值", ""));
            }
          }
          break _L$2;
        }
        mb = _M0FP410yangyiding15cairn_2dmeasure3src4core19scalar__as__measure(ctx, b, span);
      }
      if (ma.$tag === 0) {
        const _Err = ma;
        const _d = _Err._0;
        return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
      } else {
        if (mb.$tag === 0) {
          const _Err = mb;
          const _d = _Err._0;
          return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
        } else {
          const _Ok = ma;
          const _x = _Ok._0;
          const _Ok$2 = mb;
          const _y = _Ok$2._0;
          let r;
          switch (op) {
            case "+": {
              r = _M0FP410yangyiding15cairn_2dmeasure3src4core6m__add(_x, _y);
              break;
            }
            case "-": {
              r = _M0FP410yangyiding15cairn_2dmeasure3src4core6m__sub(_x, _y);
              break;
            }
            case "*": {
              r = new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasuresE2Ok(_M0FP410yangyiding15cairn_2dmeasure3src4core6m__mul(_x, _y));
              break;
            }
            case "/": {
              r = _M0FP410yangyiding15cairn_2dmeasure3src4core6m__div(_x, _y);
              break;
            }
            default: {
              const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
              const _p = "未知的运算符 ";
              _string_builder.val = `${_string_builder.val}${_p}`;
              _M0MPB13StringBuilder13write__objectGsE(_string_builder, op);
              r = new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasuresE3Err(_string_builder.val);
            }
          }
          if (r.$tag === 0) {
            const _Err = r;
            const _s = _Err._0;
            const code = _M0MPC16string6String8contains(_s, _M0FP410yangyiding15cairn_2dmeasure3src4core14measure__binopN6recordS4939) || _M0MPC16string6String8contains(_s, _M0FP410yangyiding15cairn_2dmeasure3src4core14measure__binopN6recordS4940) ? "dimension" : "domain";
            return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, code, span, _s, ""));
          } else {
            const _Ok$3 = r;
            const _m2 = _Ok$3._0;
            return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0DTP410yangyiding15cairn_2dmeasure3src4core5Value8VMeasure(_m2));
          }
        }
      }
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core11real__binop(ctx, op, x, y, span) {
    switch (op) {
      case "+": {
        const r = x + y;
        return !_M0FP410yangyiding15cairn_2dmeasure3src4core9d__finite(r) ? new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "domain", span, "结果非有限", "")) : new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0DTP410yangyiding15cairn_2dmeasure3src4core5Value5VReal(r));
      }
      case "-": {
        const r$2 = x - y;
        return !_M0FP410yangyiding15cairn_2dmeasure3src4core9d__finite(r$2) ? new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "domain", span, "结果非有限", "")) : new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0DTP410yangyiding15cairn_2dmeasure3src4core5Value5VReal(r$2));
      }
      case "*": {
        const r$3 = x * y;
        return !_M0FP410yangyiding15cairn_2dmeasure3src4core9d__finite(r$3) ? new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "domain", span, "结果非有限", "")) : new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0DTP410yangyiding15cairn_2dmeasure3src4core5Value5VReal(r$3));
      }
      case "/": {
        if (y === 0) {
          return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "domain", span, "除零", ""));
        }
        const r$4 = x / y;
        return !_M0FP410yangyiding15cairn_2dmeasure3src4core9d__finite(r$4) ? new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "domain", span, "结果非有限", "")) : new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0DTP410yangyiding15cairn_2dmeasure3src4core5Value5VReal(r$4));
      }
      case "^": {
        const _bind = _M0FP410yangyiding15cairn_2dmeasure3src4core6d__pow(x, y);
        if (_bind.$tag === 0) {
          const _Err = _bind;
          const _s = _Err._0;
          return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "domain", span, _s, ""));
        } else {
          const _Ok = _bind;
          const _r = _Ok._0;
          return !_M0FP410yangyiding15cairn_2dmeasure3src4core9d__finite(_r) ? new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "domain", span, "结果非有限", "")) : new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0DTP410yangyiding15cairn_2dmeasure3src4core5Value5VReal(_r));
        }
      }
      default: {
        const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        const _p = "未知的运算符 ";
        _string_builder.val = `${_string_builder.val}${_p}`;
        _M0MPB13StringBuilder13write__objectGsE(_string_builder, op);
        return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "params", span, _string_builder.val, ""));
      }
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core13scalar__binop(ctx, op, a, b, span) {
    _L: {
      _L$2: {
        if (a.$tag === 4) {
          break _L$2;
        } else {
          if (b.$tag === 4) {
            break _L$2;
          }
        }
        break _L;
      }
      return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "params", span, "公式名不能参与运算", ""));
    }
    let a_meas;
    if (a.$tag === 2) {
      a_meas = true;
    } else {
      a_meas = false;
    }
    let b_meas;
    if (b.$tag === 2) {
      b_meas = true;
    } else {
      b_meas = false;
    }
    if (a_meas || b_meas) {
      return _M0FP410yangyiding15cairn_2dmeasure3src4core14measure__binop(ctx, op, a, b, span);
    }
    _L$2: {
      if (a.$tag === 0) {
        const _VInt = a;
        const _x = _VInt._0;
        if (b.$tag === 0) {
          const _VInt$2 = b;
          const _y = _VInt$2._0;
          switch (op) {
            case "+": {
              return _M0FP410yangyiding15cairn_2dmeasure3src4core13i64__add__ovf(_x, _y) ? new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "domain", span, "整数溢出", "")) : new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0DTP410yangyiding15cairn_2dmeasure3src4core5Value4VInt(BigInt.asUintN(64, _x + _y)));
            }
            case "-": {
              return _M0FP410yangyiding15cairn_2dmeasure3src4core13i64__sub__ovf(_x, _y) ? new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "domain", span, "整数溢出", "")) : new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0DTP410yangyiding15cairn_2dmeasure3src4core5Value4VInt(BigInt.asUintN(64, _x - _y)));
            }
            case "*": {
              return _M0FP410yangyiding15cairn_2dmeasure3src4core13i64__mul__ovf(_x, _y) ? new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "domain", span, "整数溢出", "")) : new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0DTP410yangyiding15cairn_2dmeasure3src4core5Value4VInt(BigInt.asUintN(64, _x * _y)));
            }
            case "/": {
              if (BigInt.asUintN(64, _y) === BigInt.asUintN(64, 0n)) {
                return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "domain", span, "除零", ""));
              }
              const r = $f64_convert_i64(BigInt.asIntN(64, _x)) / $f64_convert_i64(BigInt.asIntN(64, _y));
              return !_M0FP410yangyiding15cairn_2dmeasure3src4core9d__finite(r) ? new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "domain", span, "结果非有限", "")) : new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0DTP410yangyiding15cairn_2dmeasure3src4core5Value5VReal(r));
            }
            case "^": {
              if (BigInt.asIntN(64, _y) >= BigInt.asIntN(64, 0n)) {
                const _bind = _M0FP410yangyiding15cairn_2dmeasure3src4core8i64__pow(_x, _y);
                if (_bind.$tag === 0) {
                  const _Err = _bind;
                  const _s = _Err._0;
                  return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "domain", span, _s, ""));
                } else {
                  const _Ok = _bind;
                  const _v = _Ok._0;
                  return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0DTP410yangyiding15cairn_2dmeasure3src4core5Value4VInt(_v));
                }
              } else {
                if (BigInt.asUintN(64, _x) === BigInt.asUintN(64, 0n)) {
                  return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "domain", span, "除零", "零不能取负幂"));
                } else {
                  const _bind = _M0FP410yangyiding15cairn_2dmeasure3src4core6d__pow($f64_convert_i64(BigInt.asIntN(64, _x)), $f64_convert_i64(BigInt.asIntN(64, _y)));
                  if (_bind.$tag === 0) {
                    const _Err = _bind;
                    const _s = _Err._0;
                    return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "domain", span, _s, ""));
                  } else {
                    const _Ok = _bind;
                    const _r = _Ok._0;
                    return !_M0FP410yangyiding15cairn_2dmeasure3src4core9d__finite(_r) ? new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "domain", span, "结果非有限", "")) : new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0DTP410yangyiding15cairn_2dmeasure3src4core5Value5VReal(_r));
                  }
                }
              }
            }
            default: {
              const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
              const _p = "未知的运算符 ";
              _string_builder.val = `${_string_builder.val}${_p}`;
              _M0MPB13StringBuilder13write__objectGsE(_string_builder, op);
              return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "params", span, _string_builder.val, ""));
            }
          }
        } else {
          break _L$2;
        }
      } else {
        break _L$2;
      }
    }
    let x;
    switch (a.$tag) {
      case 0: {
        const _VInt = a;
        const _i = _VInt._0;
        x = $f64_convert_i64(BigInt.asIntN(64, _i));
        break;
      }
      case 1: {
        const _VReal = a;
        x = _VReal._0;
        break;
      }
      default: {
        x = 0;
      }
    }
    let y;
    switch (b.$tag) {
      case 0: {
        const _VInt$2 = b;
        const _i$2 = _VInt$2._0;
        y = $f64_convert_i64(BigInt.asIntN(64, _i$2));
        break;
      }
      case 1: {
        const _VReal$2 = b;
        y = _VReal$2._0;
        break;
      }
      default: {
        y = 0;
      }
    }
    return _M0FP410yangyiding15cairn_2dmeasure3src4core11real__binop(ctx, op, x, y, span);
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core11binop__vals(ctx, op, a, b, span) {
    if (a.$tag === 3) {
      const _VSeq = a;
      const _x = _VSeq._0;
      if (b.$tag === 3) {
        const _VSeq$2 = b;
        const _y = _VSeq$2._0;
        if (_x.len !== _y.len) {
          const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
          const _p = "序列长度不匹配:长度 ";
          _string_builder.val = `${_string_builder.val}${_p}`;
          _M0MPB13StringBuilder13write__objectGiE(_string_builder, _x.len);
          const _p$2 = " 与 ";
          _string_builder.val = `${_string_builder.val}${_p$2}`;
          _M0MPB13StringBuilder13write__objectGiE(_string_builder, _y.len);
          const _p$3 = " 不能逐项配对";
          _string_builder.val = `${_string_builder.val}${_p$3}`;
          return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "params", span, _string_builder.val, ""));
        }
        const out = new _M0TPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core5ValueE([], 0);
        const _bind = _x.len;
        let _tmp = 0;
        while (true) {
          const i = _tmp;
          if (i < _bind) {
            if (i < 0 || i >= _x.len) {
              $panic();
            }
            const _tmp$2 = _x.buf[i];
            if (i < 0 || i >= _y.len) {
              $panic();
            }
            const _bind$2 = _M0FP410yangyiding15cairn_2dmeasure3src4core11binop__vals(ctx, op, _tmp$2, _y.buf[i], span);
            if (_bind$2.$tag === 0) {
              const _Err = _bind$2;
              const _d = _Err._0;
              return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
            } else {
              const _Ok = _bind$2;
              const _v = _Ok._0;
              _M0MPC15array5Array4pushGRPB5ArrayGdEE(out, _v);
            }
            _tmp = i + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0DTP410yangyiding15cairn_2dmeasure3src4core5Value4VSeq(out));
      } else {
        const out = new _M0TPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core5ValueE([], 0);
        const _bind = _x.len;
        let _tmp = 0;
        while (true) {
          const i = _tmp;
          if (i < _bind) {
            if (i < 0 || i >= _x.len) {
              $panic();
            }
            const _bind$2 = _M0FP410yangyiding15cairn_2dmeasure3src4core11binop__vals(ctx, op, _x.buf[i], b, span);
            if (_bind$2.$tag === 0) {
              const _Err = _bind$2;
              const _d = _Err._0;
              return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
            } else {
              const _Ok = _bind$2;
              const _v = _Ok._0;
              _M0MPC15array5Array4pushGRPB5ArrayGdEE(out, _v);
            }
            _tmp = i + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0DTP410yangyiding15cairn_2dmeasure3src4core5Value4VSeq(out));
      }
    } else {
      if (b.$tag === 3) {
        const _VSeq = b;
        const _y = _VSeq._0;
        const out = new _M0TPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core5ValueE([], 0);
        const _bind = _y.len;
        let _tmp = 0;
        while (true) {
          const i = _tmp;
          if (i < _bind) {
            if (i < 0 || i >= _y.len) {
              $panic();
            }
            const _bind$2 = _M0FP410yangyiding15cairn_2dmeasure3src4core11binop__vals(ctx, op, a, _y.buf[i], span);
            if (_bind$2.$tag === 0) {
              const _Err = _bind$2;
              const _d = _Err._0;
              return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
            } else {
              const _Ok = _bind$2;
              const _v = _Ok._0;
              _M0MPC15array5Array4pushGRPB5ArrayGdEE(out, _v);
            }
            _tmp = i + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0DTP410yangyiding15cairn_2dmeasure3src4core5Value4VSeq(out));
      } else {
        return _M0FP410yangyiding15cairn_2dmeasure3src4core13scalar__binop(ctx, op, a, b, span);
      }
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core16ascii__lower__of(name) {
    return _M0FP410yangyiding15cairn_2dmeasure3src4core13ascii__eq__ci(name, "sqrt") ? "sqrt" : _M0FP410yangyiding15cairn_2dmeasure3src4core13ascii__eq__ci(name, "sin") ? "sin" : "cos";
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core8span__of(e) {
    switch (e.$tag) {
      case 0: {
        const _ELitInt = e;
        return _ELitInt._2;
      }
      case 1: {
        const _ELitReal = e;
        return _ELitReal._2;
      }
      case 2: {
        const _EMeasure = e;
        return _EMeasure._5;
      }
      case 3: {
        const _EVar = e;
        return _EVar._1;
      }
      case 4: {
        const _ECall = e;
        return _ECall._2;
      }
      case 5: {
        const _EBinop = e;
        return _EBinop._3;
      }
      case 6: {
        const _ENeg = e;
        return _ENeg._1;
      }
      case 7: {
        const _ERange = e;
        return _ERange._3;
      }
      case 8: {
        const _EEq = e;
        return _EEq._2;
      }
      default: {
        const _EGroup = e;
        return _EGroup._1;
      }
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core12strip__group(e) {
    let _tmp = e;
    while (true) {
      const e$2 = _tmp;
      if (e$2.$tag === 9) {
        const _EGroup = e$2;
        const _inner = _EGroup._0;
        _tmp = _inner;
        continue;
      } else {
        return e$2;
      }
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core6m__cos(a) {
    const _bind = _M0FP410yangyiding15cairn_2dmeasure3src4core20b__unit__dim__vector(a.unit);
    let _bind$2;
    if (_bind.$tag === 0) {
      const _Err = _bind;
      const _e = _Err._0;
      return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasuresE3Err(_e);
    } else {
      const _Ok = _bind;
      _bind$2 = _Ok._0;
    }
    const _dm = _bind$2._0;
    const _dk = _bind$2._1;
    const _ds = _bind$2._2;
    if (BigInt.asUintN(64, _dm) !== BigInt.asUintN(64, 0n) || (BigInt.asUintN(64, _dk) !== BigInt.asUintN(64, 0n) || BigInt.asUintN(64, _ds) !== BigInt.asUintN(64, 0n))) {
      return _M0FP410yangyiding15cairn_2dmeasure3src4core6m__cosN6constrS5085;
    }
    const x = a.center_canonical;
    const center = _M0FPC14math3cos(x);
    const deriv = -_M0FPC14math3sin(x);
    if (!(center >= _M0FPB18double__min__value && center <= _M0FPB18double__max__value) || !(deriv >= _M0FPB18double__min__value && deriv <= _M0FPB18double__max__value)) {
      return _M0FP410yangyiding15cairn_2dmeasure3src4core6m__cosN6constrS5086;
    }
    const _bind$3 = [];
    const src = _M0MPB3Map3MapGsdE(new _M0TPB9ArrayViewGUsdEE(_bind$3, 0, 0), undefined);
    const _it = _M0MPB3Map4iterGsdE(a.sources);
    while (true) {
      const _bind$4 = _M0MPB4Iter4nextGUsRPC14json4JsonEE(_it);
      if (_bind$4 === undefined) {
        break;
      } else {
        const _Some = _bind$4;
        const _x = _Some;
        const _k = _x._0;
        const _v = _x._1;
        const c = _v * deriv;
        if (c !== 0) {
          _M0MPB3Map3setGsdE(src, _k, c);
        }
        continue;
      }
    }
    const sigma = _M0FP410yangyiding15cairn_2dmeasure3src4core17b__sources__sigma(src);
    if (!(sigma >= _M0FPB18double__min__value && sigma <= _M0FPB18double__max__value)) {
      return _M0FP410yangyiding15cairn_2dmeasure3src4core6m__cosN6constrS5087;
    }
    return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasuresE2Ok(new _M0TP410yangyiding15cairn_2dmeasure3src4core7Measure(center, sigma, new _M0TPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core8UnitAtomE([], 0), src));
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core6m__sin(a) {
    const _bind = _M0FP410yangyiding15cairn_2dmeasure3src4core20b__unit__dim__vector(a.unit);
    let _bind$2;
    if (_bind.$tag === 0) {
      const _Err = _bind;
      const _e = _Err._0;
      return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasuresE3Err(_e);
    } else {
      const _Ok = _bind;
      _bind$2 = _Ok._0;
    }
    const _dm = _bind$2._0;
    const _dk = _bind$2._1;
    const _ds = _bind$2._2;
    if (BigInt.asUintN(64, _dm) !== BigInt.asUintN(64, 0n) || (BigInt.asUintN(64, _dk) !== BigInt.asUintN(64, 0n) || BigInt.asUintN(64, _ds) !== BigInt.asUintN(64, 0n))) {
      return _M0FP410yangyiding15cairn_2dmeasure3src4core6m__sinN6constrS5111;
    }
    const x = a.center_canonical;
    const center = _M0FPC14math3sin(x);
    const deriv = _M0FPC14math3cos(x);
    if (!(center >= _M0FPB18double__min__value && center <= _M0FPB18double__max__value) || !(deriv >= _M0FPB18double__min__value && deriv <= _M0FPB18double__max__value)) {
      return _M0FP410yangyiding15cairn_2dmeasure3src4core6m__sinN6constrS5112;
    }
    const _bind$3 = [];
    const src = _M0MPB3Map3MapGsdE(new _M0TPB9ArrayViewGUsdEE(_bind$3, 0, 0), undefined);
    const _it = _M0MPB3Map4iterGsdE(a.sources);
    while (true) {
      const _bind$4 = _M0MPB4Iter4nextGUsRPC14json4JsonEE(_it);
      if (_bind$4 === undefined) {
        break;
      } else {
        const _Some = _bind$4;
        const _x = _Some;
        const _k = _x._0;
        const _v = _x._1;
        const c = _v * deriv;
        if (c !== 0) {
          _M0MPB3Map3setGsdE(src, _k, c);
        }
        continue;
      }
    }
    const sigma = _M0FP410yangyiding15cairn_2dmeasure3src4core17b__sources__sigma(src);
    if (!(sigma >= _M0FPB18double__min__value && sigma <= _M0FPB18double__max__value)) {
      return _M0FP410yangyiding15cairn_2dmeasure3src4core6m__sinN6constrS5113;
    }
    return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasuresE2Ok(new _M0TP410yangyiding15cairn_2dmeasure3src4core7Measure(center, sigma, new _M0TPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core8UnitAtomE([], 0), src));
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core13b__sqrt__unit(atoms, dm, dk, ds) {
    let all_even = true;
    const _bind = atoms.len;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < _bind) {
        if (i < 0 || i >= atoms.len) {
          $panic();
        }
        if ((atoms.buf[i].power % 2 | 0) !== 0) {
          all_even = false;
          break;
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    if (all_even) {
      const out = new _M0TPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core8UnitAtomE([], 0);
      const _bind$2 = atoms.len;
      let _tmp$2 = 0;
      while (true) {
        const i = _tmp$2;
        if (i < _bind$2) {
          if (i < 0 || i >= atoms.len) {
            $panic();
          }
          const p = atoms.buf[i].power / 2 | 0;
          if (p !== 0) {
            if (i < 0 || i >= atoms.len) {
              $panic();
            }
            _M0MPC15array5Array4pushGRPB5ArrayGdEE(out, new _M0TP410yangyiding15cairn_2dmeasure3src4core8UnitAtom(atoms.buf[i].name, p));
          }
          _tmp$2 = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      return new _M0DTPB6ResultGRPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core8UnitAtomEsE2Ok(_M0FP410yangyiding15cairn_2dmeasure3src4core19b__normalize__atoms(out));
    }
    if (2n === 0n) {
      $panic();
    }
    const hm = BigInt.asUintN(64, BigInt.asIntN(64, dm) / BigInt.asIntN(64, 2n));
    if (2n === 0n) {
      $panic();
    }
    const hk = BigInt.asUintN(64, BigInt.asIntN(64, dk) / BigInt.asIntN(64, 2n));
    if (2n === 0n) {
      $panic();
    }
    const hs = BigInt.asUintN(64, BigInt.asIntN(64, ds) / BigInt.asIntN(64, 2n));
    if (BigInt.asIntN(64, hm) > BigInt.asIntN(64, 2147483647n) || (BigInt.asIntN(64, hm) < BigInt.asIntN(64, 18446744071562067969n) || (BigInt.asIntN(64, hk) > BigInt.asIntN(64, 2147483647n) || (BigInt.asIntN(64, hk) < BigInt.asIntN(64, 18446744071562067969n) || (BigInt.asIntN(64, hs) > BigInt.asIntN(64, 2147483647n) || BigInt.asIntN(64, hs) < BigInt.asIntN(64, 18446744071562067969n)))))) {
      return _M0FP410yangyiding15cairn_2dmeasure3src4core13b__sqrt__unitN6constrS5137;
    }
    const out = new _M0TPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core8UnitAtomE([], 0);
    if (BigInt.asUintN(64, hm) !== BigInt.asUintN(64, 0n)) {
      _M0MPC15array5Array4pushGRPB5ArrayGdEE(out, new _M0TP410yangyiding15cairn_2dmeasure3src4core8UnitAtom("m", Number(BigInt.asIntN(32, hm)) | 0));
    }
    if (BigInt.asUintN(64, hk) !== BigInt.asUintN(64, 0n)) {
      _M0MPC15array5Array4pushGRPB5ArrayGdEE(out, new _M0TP410yangyiding15cairn_2dmeasure3src4core8UnitAtom("kg", Number(BigInt.asIntN(32, hk)) | 0));
    }
    if (BigInt.asUintN(64, hs) !== BigInt.asUintN(64, 0n)) {
      _M0MPC15array5Array4pushGRPB5ArrayGdEE(out, new _M0TP410yangyiding15cairn_2dmeasure3src4core8UnitAtom("s", Number(BigInt.asIntN(32, hs)) | 0));
    }
    return new _M0DTPB6ResultGRPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core8UnitAtomEsE2Ok(out);
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core7m__sqrt(a) {
    const _bind = _M0FP410yangyiding15cairn_2dmeasure3src4core20b__unit__dim__vector(a.unit);
    let _bind$2;
    if (_bind.$tag === 0) {
      const _Err = _bind;
      const _e = _Err._0;
      return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasuresE3Err(_e);
    } else {
      const _Ok = _bind;
      _bind$2 = _Ok._0;
    }
    const _dm = _bind$2._0;
    const _dk = _bind$2._1;
    const _ds = _bind$2._2;
    let _tmp;
    if (2n === 0n) {
      $panic();
    }
    if (BigInt.asUintN(64, BigInt.asUintN(64, BigInt.asIntN(64, _dm) % BigInt.asIntN(64, 2n))) !== BigInt.asUintN(64, 0n)) {
      _tmp = true;
    } else {
      let _tmp$2;
      if (2n === 0n) {
        $panic();
      }
      if (BigInt.asUintN(64, BigInt.asUintN(64, BigInt.asIntN(64, _dk) % BigInt.asIntN(64, 2n))) !== BigInt.asUintN(64, 0n)) {
        _tmp$2 = true;
      } else {
        if (2n === 0n) {
          $panic();
        }
        _tmp$2 = BigInt.asUintN(64, BigInt.asUintN(64, BigInt.asIntN(64, _ds) % BigInt.asIntN(64, 2n))) !== BigInt.asUintN(64, 0n);
      }
      _tmp = _tmp$2;
    }
    if (_tmp) {
      return _M0FP410yangyiding15cairn_2dmeasure3src4core7m__sqrtN6constrS5155;
    }
    const a0 = a.center_canonical;
    if (a0 < 0) {
      return _M0FP410yangyiding15cairn_2dmeasure3src4core7m__sqrtN6constrS5156;
    }
    let center = Math.sqrt(a0);
    if (center === 0) {
      center = 0;
    }
    const _bind$3 = [];
    const src = _M0MPB3Map3MapGsdE(new _M0TPB9ArrayViewGUsdEE(_bind$3, 0, 0), undefined);
    if (a0 === 0) {
      if (a.sigma_canonical > 0) {
        return _M0FP410yangyiding15cairn_2dmeasure3src4core7m__sqrtN6constrS5157;
      }
    } else {
      const deriv = 0.5 / center;
      if (!(deriv >= _M0FPB18double__min__value && deriv <= _M0FPB18double__max__value)) {
        return _M0FP410yangyiding15cairn_2dmeasure3src4core7m__sqrtN6constrS5158;
      }
      const _it = _M0MPB3Map4iterGsdE(a.sources);
      while (true) {
        const _bind$4 = _M0MPB4Iter4nextGUsRPC14json4JsonEE(_it);
        if (_bind$4 === undefined) {
          break;
        } else {
          const _Some = _bind$4;
          const _x = _Some;
          const _k = _x._0;
          const _v = _x._1;
          const c = _v * deriv;
          if (c !== 0) {
            _M0MPB3Map3setGsdE(src, _k, c);
          }
          continue;
        }
      }
    }
    const sigma = _M0FP410yangyiding15cairn_2dmeasure3src4core17b__sources__sigma(src);
    if (!(sigma >= _M0FPB18double__min__value && sigma <= _M0FPB18double__max__value)) {
      return _M0FP410yangyiding15cairn_2dmeasure3src4core7m__sqrtN6constrS5159;
    }
    const _bind$4 = _M0FP410yangyiding15cairn_2dmeasure3src4core13b__sqrt__unit(a.unit, _dm, _dk, _ds);
    let unit;
    if (_bind$4.$tag === 0) {
      const _Err = _bind$4;
      const _e = _Err._0;
      return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasuresE3Err(_e);
    } else {
      const _Ok = _bind$4;
      unit = _Ok._0;
    }
    return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core7MeasuresE2Ok(new _M0TP410yangyiding15cairn_2dmeasure3src4core7Measure(center, sigma, _M0FP410yangyiding15cairn_2dmeasure3src4core26b__fold__if__dimensionless(unit), src));
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core9trig__cos(x) {
    let r = x;
    const _p = r;
    if ((_p < 0 ? -_p : _p) > 6.2831853071795862) {
      const k = $i64_trunc_f64(r / 6.2831853071795862);
      r = r - $f64_convert_i64(BigInt.asIntN(64, k)) * 6.2831853071795862;
    }
    if (r > 3.1415926535897931) {
      r = r - 6.2831853071795862;
    } else {
      if (r < -3.1415926535897931) {
        r = r + 6.2831853071795862;
      }
    }
    const r2 = r * r;
    let term = 1;
    let s = 0;
    let n = 0;
    while (true) {
      if (n <= 40) {
        s = s + term;
        term = -term * r2 / (((n + 1 | 0) + 0) * ((n + 2 | 0) + 0));
        let _tmp;
        const _p$2 = term;
        if ((_p$2 < 0 ? -_p$2 : _p$2) < 1e-018) {
          _tmp = n > 5;
        } else {
          _tmp = false;
        }
        if (_tmp) {
          break;
        }
        n = n + 2 | 0;
        continue;
      } else {
        break;
      }
    }
    return s;
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core9trig__sin(x) {
    let r = x;
    const _p = r;
    if ((_p < 0 ? -_p : _p) > 6.2831853071795862) {
      const k = $i64_trunc_f64(r / 6.2831853071795862);
      r = r - $f64_convert_i64(BigInt.asIntN(64, k)) * 6.2831853071795862;
    }
    if (r > 3.1415926535897931) {
      r = r - 6.2831853071795862;
    } else {
      if (r < -3.1415926535897931) {
        r = r + 6.2831853071795862;
      }
    }
    const r2 = r * r;
    let term = r;
    let s = 0;
    let n = 1;
    while (true) {
      if (n <= 40) {
        s = s + term;
        term = -term * r2 / (((n + 1 | 0) + 0) * ((n + 2 | 0) + 0));
        let _tmp;
        const _p$2 = term;
        if ((_p$2 < 0 ? -_p$2 : _p$2) < 1e-018) {
          _tmp = n > 5;
        } else {
          _tmp = false;
        }
        if (_tmp) {
          break;
        }
        n = n + 2 | 0;
        continue;
      } else {
        break;
      }
    }
    return s;
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core10math__real(ctx, fname, d, span) {
    if (fname === "sqrt") {
      if (d < 0) {
        return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "domain", span, "sqrt 的参数不能为负", "试试 sqrt(4)"));
      }
      const r = Math.sqrt(d);
      if (!_M0FP410yangyiding15cairn_2dmeasure3src4core9d__finite(r)) {
        return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "domain", span, "结果非有限", ""));
      }
      return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0DTP410yangyiding15cairn_2dmeasure3src4core5Value5VReal(r));
    } else {
      if (fname === "sin") {
        const r = _M0FP410yangyiding15cairn_2dmeasure3src4core9trig__sin(d);
        if (!_M0FP410yangyiding15cairn_2dmeasure3src4core9d__finite(r)) {
          return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "domain", span, "结果非有限", ""));
        }
        return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0DTP410yangyiding15cairn_2dmeasure3src4core5Value5VReal(r));
      } else {
        const r = _M0FP410yangyiding15cairn_2dmeasure3src4core9trig__cos(d);
        if (!_M0FP410yangyiding15cairn_2dmeasure3src4core9d__finite(r)) {
          return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "domain", span, "结果非有限", ""));
        }
        return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0DTP410yangyiding15cairn_2dmeasure3src4core5Value5VReal(r));
      }
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core11math__apply(ctx, fname, v, span) {
    switch (v.$tag) {
      case 3: {
        const _VSeq = v;
        const _items = _VSeq._0;
        const out = new _M0TPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core5ValueE([], 0);
        const _bind = _items.len;
        const _bind$2 = _items.buf;
        let _tmp = 0;
        while (true) {
          const _ = _tmp;
          if (_ < _bind) {
            const it = _bind$2[_];
            const _bind$3 = _M0FP410yangyiding15cairn_2dmeasure3src4core11math__apply(ctx, fname, it, span);
            if (_bind$3.$tag === 0) {
              const _Err = _bind$3;
              const _d = _Err._0;
              return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
            } else {
              const _Ok = _bind$3;
              const _x = _Ok._0;
              _M0MPC15array5Array4pushGRPB5ArrayGdEE(out, _x);
            }
            _tmp = _ + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0DTP410yangyiding15cairn_2dmeasure3src4core5Value4VSeq(out));
      }
      case 2: {
        const _VMeasure = v;
        const _m = _VMeasure._0;
        const r = fname === "sqrt" ? _M0FP410yangyiding15cairn_2dmeasure3src4core7m__sqrt(_m) : fname === "sin" ? _M0FP410yangyiding15cairn_2dmeasure3src4core6m__sin(_m) : _M0FP410yangyiding15cairn_2dmeasure3src4core6m__cos(_m);
        if (r.$tag === 1) {
          const _Ok = r;
          const _m2 = _Ok._0;
          return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0DTP410yangyiding15cairn_2dmeasure3src4core5Value8VMeasure(_m2));
        } else {
          const _Err = r;
          const _s = _Err._0;
          return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "dimension", span, _s, ""));
        }
      }
      case 0: {
        const _VInt = v;
        const _i = _VInt._0;
        const d = $f64_convert_i64(BigInt.asIntN(64, _i));
        return _M0FP410yangyiding15cairn_2dmeasure3src4core10math__real(ctx, fname, d, span);
      }
      case 1: {
        const _VReal = v;
        const _d = _VReal._0;
        return _M0FP410yangyiding15cairn_2dmeasure3src4core10math__real(ctx, fname, _d, span);
      }
      default: {
        return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "params", span, "公式名不能参与运算", ""));
      }
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core9poly__add(a, b) {
    const n = a.len > b.len ? a.len : b.len;
    const out = new _M0TPB5ArrayGdE([], 0);
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < n) {
        let x;
        if (i < a.len) {
          if (i < 0 || i >= a.len) {
            $panic();
          }
          x = a.buf[i];
        } else {
          x = 0;
        }
        let y;
        if (i < b.len) {
          if (i < 0 || i >= b.len) {
            $panic();
          }
          y = b.buf[i];
        } else {
          y = 0;
        }
        _M0MPC15array5Array4pushGdE(out, x + y);
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return out;
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core17ascii__lower__of2(name) {
    return _M0FP410yangyiding15cairn_2dmeasure3src4core13ascii__eq__ci(name, "solve") ? "solve" : _M0FP410yangyiding15cairn_2dmeasure3src4core13ascii__eq__ci(name, "each") ? "each" : _M0FP410yangyiding15cairn_2dmeasure3src4core13ascii__eq__ci(name, "sqrt") ? "sqrt" : _M0FP410yangyiding15cairn_2dmeasure3src4core13ascii__eq__ci(name, "sin") ? "sin" : _M0FP410yangyiding15cairn_2dmeasure3src4core13ascii__eq__ci(name, "cos") ? "cos" : name;
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core23poly__contains__unknown(e, unknown) {
    let _tmp = e;
    _L: while (true) {
      const e$2 = _tmp;
      switch (e$2.$tag) {
        case 0: {
          return false;
        }
        case 1: {
          return false;
        }
        case 2: {
          return false;
        }
        case 3: {
          const _EVar = e$2;
          const _n = _EVar._0;
          return _n === unknown;
        }
        case 5: {
          const _EBinop = e$2;
          const _l = _EBinop._1;
          const _r = _EBinop._2;
          if (_M0FP410yangyiding15cairn_2dmeasure3src4core23poly__contains__unknown(_l, unknown)) {
            return true;
          } else {
            _tmp = _r;
            continue _L;
          }
        }
        case 6: {
          const _ENeg = e$2;
          const _x = _ENeg._0;
          _tmp = _x;
          continue _L;
        }
        case 7: {
          const _ERange = e$2;
          const _l$2 = _ERange._0;
          const _r$2 = _ERange._1;
          const _s = _ERange._2;
          const a = _M0FP410yangyiding15cairn_2dmeasure3src4core23poly__contains__unknown(_l$2, unknown);
          const b2 = _M0FP410yangyiding15cairn_2dmeasure3src4core23poly__contains__unknown(_r$2, unknown);
          let c;
          if (_s === undefined) {
            c = false;
          } else {
            const _Some = _s;
            const _se = _Some;
            c = _M0FP410yangyiding15cairn_2dmeasure3src4core23poly__contains__unknown(_se, unknown);
          }
          return a || (b2 || c);
        }
        case 8: {
          const _EEq = e$2;
          const _l$3 = _EEq._0;
          const _r$3 = _EEq._1;
          if (_M0FP410yangyiding15cairn_2dmeasure3src4core23poly__contains__unknown(_l$3, unknown)) {
            return true;
          } else {
            _tmp = _r$3;
            continue _L;
          }
        }
        case 9: {
          const _EGroup = e$2;
          const _x$2 = _EGroup._0;
          _tmp = _x$2;
          continue _L;
        }
        default: {
          const _ECall = e$2;
          const _args = _ECall._1;
          let f = false;
          const _bind = _args.len;
          const _bind$2 = _args.buf;
          let _tmp$2 = 0;
          while (true) {
            const _ = _tmp$2;
            if (_ < _bind) {
              const a$2 = _bind$2[_];
              if (_M0FP410yangyiding15cairn_2dmeasure3src4core23poly__contains__unknown(a$2, unknown)) {
                f = true;
              }
              _tmp$2 = _ + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          return f;
        }
      }
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core16resolve__formula(ctx, name) {
    const _bind = _M0MPB3Map3getGsRP410yangyiding15cairn_2dmeasure3src4core10FormulaDefE(ctx.formulas, name);
    if (_bind === undefined) {
      _L: {
        const _bind$2 = _M0MPB3Map3getGsRP410yangyiding15cairn_2dmeasure3src4core5ValueE(ctx.env, name);
        if (_bind$2 === undefined) {
          break _L;
        } else {
          const _Some = _bind$2;
          const _x = _Some;
          if (_x.$tag === 4) {
            const _VFormula = _x;
            const _sig = _VFormula._0;
            return _M0MPB3Map3getGsRP410yangyiding15cairn_2dmeasure3src4core10FormulaDefE(ctx.formulas, _sig.name);
          } else {
            break _L;
          }
        }
      }
      return undefined;
    } else {
      const _Some = _bind;
      const _d = _Some;
      return _d;
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core18strip__group__list(args) {
    const out = new _M0TPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core4ExprE([], 0);
    const _bind = args.len;
    const _bind$2 = args.buf;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind) {
        const a = _bind$2[_];
        _M0MPC15array5Array4pushGRPB5ArrayGdEE(out, _M0FP410yangyiding15cairn_2dmeasure3src4core12strip__group(a));
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return out;
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core9poly__mul(a, b) {
    const deg = (a.len + b.len | 0) - 2 | 0;
    if (deg > 40) {
      return _M0FP410yangyiding15cairn_2dmeasure3src4core9poly__mulN6constrS5300;
    }
    const out = new _M0TPB5ArrayGdE([], 0);
    const _bind = (a.len + b.len | 0) - 1 | 0;
    let _tmp = 0;
    while (true) {
      const _i = _tmp;
      if (_i < _bind) {
        _M0MPC15array5Array4pushGdE(out, 0);
        _tmp = _i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    const _bind$2 = a.len;
    let _tmp$2 = 0;
    while (true) {
      const i = _tmp$2;
      if (i < _bind$2) {
        const _bind$3 = b.len;
        let _tmp$3 = 0;
        while (true) {
          const j = _tmp$3;
          if (j < _bind$3) {
            const _index_2 = i + j | 0;
            if (_index_2 < 0 || _index_2 >= out.len) {
              $panic();
            }
            const _tmp$4 = out.buf[_index_2];
            if (i < 0 || i >= a.len) {
              $panic();
            }
            const _tmp$5 = a.buf[i];
            if (j < 0 || j >= b.len) {
              $panic();
            }
            const _bind$4 = _tmp$4 + _tmp$5 * b.buf[j];
            if (_index_2 < 0 || _index_2 >= out.len) {
              $panic();
            }
            out.buf[_index_2] = _bind$4;
            _tmp$3 = j + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        _tmp$2 = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    const _bind$3 = out.len;
    const _bind$4 = out.buf;
    let _tmp$3 = 0;
    while (true) {
      const _ = _tmp$3;
      if (_ < _bind$3) {
        const c = _bind$4[_];
        if (!_M0FP410yangyiding15cairn_2dmeasure3src4core9d__finite(c)) {
          return _M0FP410yangyiding15cairn_2dmeasure3src4core9poly__mulN6constrS5301;
        }
        _tmp$3 = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return new _M0DTPB6ResultGRPB5ArrayGdEsE2Ok(out);
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core9poly__neg(a) {
    const out = new _M0TPB5ArrayGdE([], 0);
    const _bind = a.len;
    const _bind$2 = a.buf;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind) {
        const c = _bind$2[_];
        _M0MPC15array5Array4pushGdE(out, -c);
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return out;
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core9poly__pow(a, n) {
    if (BigInt.asUintN(64, n) === BigInt.asUintN(64, 0n)) {
      return new _M0DTPB6ResultGRPB5ArrayGdEsE2Ok(new _M0TPB5ArrayGdE([1], 1));
    }
    let result = new _M0TPB5ArrayGdE([1], 1);
    let base = a;
    let k = n;
    while (true) {
      if (BigInt.asIntN(64, k) > BigInt.asIntN(64, 0n)) {
        const _tmp = k;
        if (2n === 0n) {
          $panic();
        }
        if (BigInt.asUintN(64, BigInt.asUintN(64, BigInt.asIntN(64, _tmp) % BigInt.asIntN(64, 2n))) === BigInt.asUintN(64, 1n)) {
          const _bind = _M0FP410yangyiding15cairn_2dmeasure3src4core9poly__mul(result, base);
          if (_bind.$tag === 0) {
            const _Err = _bind;
            const _s = _Err._0;
            return new _M0DTPB6ResultGRPB5ArrayGdEsE3Err(_s);
          } else {
            const _Ok = _bind;
            const _r = _Ok._0;
            result = _r;
          }
        }
        const _tmp$2 = k;
        if (2n === 0n) {
          $panic();
        }
        k = BigInt.asUintN(64, BigInt.asIntN(64, _tmp$2) / BigInt.asIntN(64, 2n));
        if (BigInt.asIntN(64, k) > BigInt.asIntN(64, 0n)) {
          const _bind = _M0FP410yangyiding15cairn_2dmeasure3src4core9poly__mul(base, base);
          if (_bind.$tag === 0) {
            const _Err = _bind;
            const _s = _Err._0;
            return new _M0DTPB6ResultGRPB5ArrayGdEsE3Err(_s);
          } else {
            const _Ok = _bind;
            const _r = _Ok._0;
            base = _r;
          }
        }
        continue;
      } else {
        break;
      }
    }
    return new _M0DTPB6ResultGRPB5ArrayGdEsE2Ok(result);
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core9poly__sub(a, b) {
    const n = a.len > b.len ? a.len : b.len;
    const out = new _M0TPB5ArrayGdE([], 0);
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < n) {
        let x;
        if (i < a.len) {
          if (i < 0 || i >= a.len) {
            $panic();
          }
          x = a.buf[i];
        } else {
          x = 0;
        }
        let y;
        if (i < b.len) {
          if (i < 0 || i >= b.len) {
            $panic();
          }
          y = b.buf[i];
        } else {
          y = 0;
        }
        _M0MPC15array5Array4pushGdE(out, x - y);
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return out;
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core10poly__trim(a) {
    let n = a.len;
    while (true) {
      let _tmp;
      if (n > 0) {
        const _bind = n - 1 | 0;
        if (_bind < 0 || _bind >= a.len) {
          $panic();
        }
        _tmp = a.buf[_bind] === 0;
      } else {
        _tmp = false;
      }
      if (_tmp) {
        n = n - 1 | 0;
        continue;
      } else {
        break;
      }
    }
    const out = new _M0TPB5ArrayGdE([], 0);
    const _bind = n;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < _bind) {
        if (i < 0 || i >= a.len) {
          $panic();
        }
        _M0MPC15array5Array4pushGdE(out, a.buf[i]);
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return out;
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core20b__double__decompose(x) {
    const bits = $f64_reinterpret_i64(x);
    const neg = BigInt.asUintN(64, BigInt.asUintN(64, BigInt.asIntN(64, bits) >> BigInt(63 & 63)) & 1n);
    const expf = Number(BigInt.asIntN(32, BigInt.asUintN(64, BigInt.asUintN(64, BigInt.asIntN(64, bits) >> BigInt(52 & 63)) & 2047n))) | 0;
    const frac = BigInt.asUintN(64, bits & 4503599627370495n);
    let mant = frac;
    let e = -1074;
    if (expf !== 0) {
      mant = BigInt.asUintN(64, frac + 4503599627370496n);
      e = expf - 1075 | 0;
    }
    const sgn = BigInt.asUintN(64, neg) === BigInt.asUintN(64, 1n) ? 18446744073709551615n : 1n;
    return { _0: sgn, _1: mant, _2: e };
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core21b__coeffs__to__bigint(coeffs) {
    const n = coeffs.len;
    const sgns = _M0MPC15array5Array4makeGlE(n, 1n);
    const mants = _M0MPC15array5Array4makeGlE(n, 0n);
    const exps = _M0MPC15array5Array4makeGiE(n, 0);
    let min_e = 0;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < n) {
        if (i < 0 || i >= coeffs.len) {
          $panic();
        }
        const _bind = _M0FP410yangyiding15cairn_2dmeasure3src4core20b__double__decompose(coeffs.buf[i]);
        const _s = _bind._0;
        const _m = _bind._1;
        const _e = _bind._2;
        if (i < 0 || i >= sgns.len) {
          $panic();
        }
        sgns.buf[i] = _s;
        if (i < 0 || i >= mants.len) {
          $panic();
        }
        mants.buf[i] = _m;
        if (i < 0 || i >= exps.len) {
          $panic();
        }
        exps.buf[i] = _e;
        if (BigInt.asUintN(64, _m) !== BigInt.asUintN(64, 0n) && _e < min_e) {
          min_e = _e;
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    const shift = -min_e | 0;
    const out = new _M0TPB5ArrayGRPC16bigint6BigIntE([], 0);
    let _tmp$2 = 0;
    while (true) {
      const i = _tmp$2;
      if (i < n) {
        if (i < 0 || i >= mants.len) {
          $panic();
        }
        const m = mants.buf[i];
        if (BigInt.asUintN(64, m) === BigInt.asUintN(64, 0n)) {
          _M0MPC15array5Array4pushGRPC16bigint6BigIntE(out, _M0MPC16bigint6BigInt9from__int(0));
        } else {
          if (i < 0 || i >= sgns.len) {
            $panic();
          }
          const v = _M0MPC16bigint6BigInt11from__int64(BigInt.asUintN(64, sgns.buf[i] * m));
          if (i < 0 || i >= exps.len) {
            $panic();
          }
          const k = exps.buf[i] + shift | 0;
          if (k > 0) {
            _M0MPC15array5Array4pushGRPC16bigint6BigIntE(out, _M0IPC16bigint6BigIntPB3Shl3shl(v, k));
          } else {
            _M0MPC15array5Array4pushGRPC16bigint6BigIntE(out, v);
          }
        }
        _tmp$2 = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return out;
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core21b__dyadic__to__double(num, shift) {
    if (_M0MPC16bigint6BigInt8is__zero(num)) {
      return 0;
    }
    const neg = _M0MPC16bigint6BigInt12compare__int(num, 0) < 0;
    const mag = _M0MPC16bigint6BigInt3abs(num);
    const bits = _M0MPC16bigint6BigInt11bit__length(mag);
    let value = 0;
    if (bits <= 53) {
      value = _M0FPC14math6scalbn($f64_convert_i64_u(BigInt.asUintN(64, _M0MPC16bigint6BigInt10to__uint64(mag))), -shift | 0);
    } else {
      const drop = bits - 54 | 0;
      const top = _M0MPC16bigint6BigInt10to__uint64(_M0IPC16bigint6BigIntPB3Shr3shr(mag, drop));
      const sticky = _M0MPC16bigint6BigInt3ctz(mag) < drop;
      let sig = BigInt.asUintN(64, BigInt.asUintN(64, top) >> BigInt(1 & 63));
      let exp = drop + 1 | 0;
      if (BigInt.asUintN(64, BigInt.asUintN(64, top & 1n)) === BigInt.asUintN(64, 1n) && (sticky || BigInt.asUintN(64, BigInt.asUintN(64, sig & 1n)) === BigInt.asUintN(64, 1n))) {
        sig = BigInt.asUintN(64, sig + 1n);
        if (BigInt.asUintN(64, sig) === BigInt.asUintN(64, 9007199254740992n)) {
          sig = BigInt.asUintN(64, BigInt.asUintN(64, sig) >> BigInt(1 & 63));
          exp = exp + 1 | 0;
        }
      }
      value = _M0FPC14math6scalbn($f64_convert_i64_u(BigInt.asUintN(64, sig)), exp - shift | 0);
    }
    return neg ? -value : value;
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core17b__eval__abs__sum(coeffs, x) {
    let v = 0;
    let s = 0;
    const ax = Math.abs(x);
    let i = coeffs.len - 1 | 0;
    while (true) {
      if (i >= 0) {
        const _tmp = v * x;
        const _bind = i;
        if (_bind < 0 || _bind >= coeffs.len) {
          $panic();
        }
        v = _tmp + coeffs.buf[_bind];
        const _tmp$2 = s * ax;
        const _bind$2 = i;
        if (_bind$2 < 0 || _bind$2 >= coeffs.len) {
          $panic();
        }
        s = _tmp$2 + Math.abs(coeffs.buf[_bind$2]);
        i = i - 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return { _0: v, _1: s };
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core26b__interval__small__enough(lo, hi, shift, factor) {
    const w = _M0IPC16bigint6BigIntPB3Sub3sub(hi, lo);
    let scale = _M0IPC16bigint6BigIntPB3Shl3shl(_M0MPC16bigint6BigInt9from__int(1), shift);
    const alo = _M0MPC16bigint6BigInt3abs(lo);
    const ahi = _M0MPC16bigint6BigInt3abs(hi);
    if (_M0IPC16bigint6BigIntPB7Compare7compare(alo, scale) > 0) {
      scale = alo;
    }
    if (_M0IPC16bigint6BigIntPB7Compare7compare(ahi, scale) > 0) {
      scale = ahi;
    }
    return _M0IPC16bigint6BigIntPB7Compare7compare(_M0IPC16bigint6BigIntPB3Mul3mul(w, _M0MPC16bigint6BigInt11from__int64(factor)), scale) <= 0;
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core18b__poly__eval__int(poly, x) {
    const bx = _M0MPC16bigint6BigInt11from__int64(x);
    let acc = _M0MPC16bigint6BigInt9from__int(0);
    let i = poly.len - 1 | 0;
    while (true) {
      if (i >= 0) {
        const _tmp = _M0IPC16bigint6BigIntPB3Mul3mul(acc, bx);
        const _bind = i;
        if (_bind < 0 || _bind >= poly.len) {
          $panic();
        }
        acc = _M0IPC16bigint6BigIntPB3Add3add(_tmp, poly.buf[_bind]);
        i = i - 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return acc;
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core14b__bigint__gcd(a, b) {
    let x = _M0MPC16bigint6BigInt3abs(a);
    let y = _M0MPC16bigint6BigInt3abs(b);
    while (true) {
      if (!_M0MPC16bigint6BigInt8is__zero(y)) {
        const _bind = _M0MPC16bigint6BigInt8div__rem(x, y);
        const _r = _bind._1;
        x = y;
        y = _r;
        continue;
      } else {
        break;
      }
    }
    return x;
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core13b__poly__trim(p) {
    let n = p.len;
    while (true) {
      let _tmp;
      if (n > 0) {
        const _bind = n - 1 | 0;
        if (_bind < 0 || _bind >= p.len) {
          $panic();
        }
        _tmp = _M0MPC16bigint6BigInt8is__zero(p.buf[_bind]);
      } else {
        _tmp = false;
      }
      if (_tmp) {
        n = n - 1 | 0;
        continue;
      } else {
        break;
      }
    }
    const out = new _M0TPB5ArrayGRPC16bigint6BigIntE([], 0);
    const _bind = n;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < _bind) {
        if (i < 0 || i >= p.len) {
          $panic();
        }
        _M0MPC15array5Array4pushGRPC16bigint6BigIntE(out, p.buf[i]);
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return out;
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core18b__poly__normalize(p) {
    const trimmed = _M0FP410yangyiding15cairn_2dmeasure3src4core13b__poly__trim(p);
    if (trimmed.len === 0) {
      return trimmed;
    }
    let g = _M0MPC16bigint6BigInt9from__int(0);
    const _bind = trimmed.len;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < _bind) {
        const _tmp$2 = g;
        if (i < 0 || i >= trimmed.len) {
          $panic();
        }
        g = _M0FP410yangyiding15cairn_2dmeasure3src4core14b__bigint__gcd(_tmp$2, trimmed.buf[i]);
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    if (_M0MPC16bigint6BigInt8is__zero(g) || _M0MPC16bigint6BigInt10equal__int(g, 1)) {
      return trimmed;
    }
    const out = new _M0TPB5ArrayGRPC16bigint6BigIntE([], 0);
    const _bind$2 = trimmed.len;
    let _tmp$2 = 0;
    while (true) {
      const i = _tmp$2;
      if (i < _bind$2) {
        if (i < 0 || i >= trimmed.len) {
          $panic();
        }
        _M0MPC15array5Array4pushGRPC16bigint6BigIntE(out, _M0IPC16bigint6BigIntPB3Div3div(trimmed.buf[i], g));
        _tmp$2 = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return out;
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core21b__poly__sign__dyadic(q, num, shift) {
    const d = q.len - 1 | 0;
    if (d < 0) {
      return 0;
    }
    const base = _M0IPC16bigint6BigIntPB3Shl3shl(_M0MPC16bigint6BigInt9from__int(1), shift);
    let factor = base;
    if (d < 0 || d >= q.len) {
      $panic();
    }
    let acc = q.buf[d];
    let i = d - 1 | 0;
    while (true) {
      if (i >= 0) {
        const _tmp = _M0IPC16bigint6BigIntPB3Mul3mul(acc, num);
        const _bind = i;
        if (_bind < 0 || _bind >= q.len) {
          $panic();
        }
        acc = _M0IPC16bigint6BigIntPB3Add3add(_tmp, _M0IPC16bigint6BigIntPB3Mul3mul(q.buf[_bind], factor));
        factor = _M0IPC16bigint6BigIntPB3Mul3mul(factor, base);
        i = i - 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return _M0MPC16bigint6BigInt8is__zero(acc) ? 0 : _M0MPC16bigint6BigInt12compare__int(acc, 0) < 0 ? -1 : 1;
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core19b__sign__variations(seq, num, shift) {
    let prev = 0;
    let v = 0;
    const _bind = seq.len;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < _bind) {
        if (i < 0 || i >= seq.len) {
          $panic();
        }
        const s = _M0FP410yangyiding15cairn_2dmeasure3src4core21b__poly__sign__dyadic(seq.buf[i], num, shift);
        if (s !== 0) {
          if (prev !== 0 && s !== prev) {
            v = v + 1 | 0;
          }
          prev = s;
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return v;
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core14b__poly__deriv(p) {
    const n = p.len;
    const out = new _M0TPB5ArrayGRPC16bigint6BigIntE([], 0);
    let _tmp = 1;
    while (true) {
      const i = _tmp;
      if (i < n) {
        if (i < 0 || i >= p.len) {
          $panic();
        }
        _M0MPC15array5Array4pushGRPC16bigint6BigIntE(out, _M0IPC16bigint6BigIntPB3Mul3mul(p.buf[i], _M0MPC16bigint6BigInt9from__int(i)));
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return _M0FP410yangyiding15cairn_2dmeasure3src4core13b__poly__trim(out);
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core20b__poly__pseudo__rem(a, b) {
    const n = b.len - 1 | 0;
    if (n < 0 || n >= b.len) {
      $panic();
    }
    const lc = b.buf[n];
    let r = _M0MPC15array5Array4copyGRPC16bigint6BigIntE(a);
    let steps = 0;
    while (true) {
      if (r.len > 0 && (r.len - 1 | 0) >= n) {
        const d = (r.len - 1 | 0) - n | 0;
        const _bind = r;
        const _bind$2 = r.len - 1 | 0;
        if (_bind$2 < 0 || _bind$2 >= _bind.len) {
          $panic();
        }
        const rlc = _bind.buf[_bind$2];
        const _bind$3 = r.len;
        let _tmp = 0;
        while (true) {
          const i = _tmp;
          if (i < _bind$3) {
            const _bind$4 = r;
            const _bind$5 = r;
            if (i < 0 || i >= _bind$5.len) {
              $panic();
            }
            const _bind$6 = _M0IPC16bigint6BigIntPB3Mul3mul(_bind$5.buf[i], lc);
            if (i < 0 || i >= _bind$4.len) {
              $panic();
            }
            _bind$4.buf[i] = _bind$6;
            _tmp = i + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        const _bind$4 = b.len;
        let _tmp$2 = 0;
        while (true) {
          const i = _tmp$2;
          if (i < _bind$4) {
            const _bind$5 = r;
            const _bind$6 = i + d | 0;
            const _bind$7 = r;
            const _bind$8 = i + d | 0;
            if (_bind$8 < 0 || _bind$8 >= _bind$7.len) {
              $panic();
            }
            const _tmp$3 = _bind$7.buf[_bind$8];
            if (i < 0 || i >= b.len) {
              $panic();
            }
            const _bind$9 = _M0IPC16bigint6BigIntPB3Sub3sub(_tmp$3, _M0IPC16bigint6BigIntPB3Mul3mul(rlc, b.buf[i]));
            if (_bind$6 < 0 || _bind$6 >= _bind$5.len) {
              $panic();
            }
            _bind$5.buf[_bind$6] = _bind$9;
            _tmp$2 = i + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        r = _M0FP410yangyiding15cairn_2dmeasure3src4core13b__poly__trim(r);
        steps = steps + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return { _0: r, _1: steps };
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core18b__sturm__sequence(p) {
    const seq = new _M0TPB5ArrayGRPB5ArrayGRPC16bigint6BigIntEE([], 0);
    _M0MPC15array5Array4pushGRPB5ArrayGdEE(seq, p);
    const d = _M0FP410yangyiding15cairn_2dmeasure3src4core14b__poly__deriv(p);
    _M0MPC15array5Array4pushGRPB5ArrayGdEE(seq, _M0FP410yangyiding15cairn_2dmeasure3src4core18b__poly__normalize(d));
    let i = 1;
    while (true) {
      if (i < seq.len) {
        const _bind = i;
        if (_bind < 0 || _bind >= seq.len) {
          $panic();
        }
        const b = seq.buf[_bind];
        if (b.len <= 1) {
          break;
        }
        const _bind$2 = i - 1 | 0;
        if (_bind$2 < 0 || _bind$2 >= seq.len) {
          $panic();
        }
        const a = seq.buf[_bind$2];
        const _bind$3 = _M0FP410yangyiding15cairn_2dmeasure3src4core20b__poly__pseudo__rem(a, b);
        const _rem = _bind$3._0;
        const _steps = _bind$3._1;
        if (_rem.len === 0) {
          break;
        }
        const _bind$4 = b.len - 1 | 0;
        if (_bind$4 < 0 || _bind$4 >= b.len) {
          $panic();
        }
        const lc_neg = _M0MPC16bigint6BigInt12compare__int(b.buf[_bind$4], 0) < 0;
        const odd = (_steps % 2 | 0) === 1;
        const q = new _M0TPB5ArrayGRPC16bigint6BigIntE([], 0);
        if (lc_neg && odd) {
          const _bind$5 = _rem.len;
          let _tmp = 0;
          while (true) {
            const j = _tmp;
            if (j < _bind$5) {
              if (j < 0 || j >= _rem.len) {
                $panic();
              }
              _M0MPC15array5Array4pushGRPC16bigint6BigIntE(q, _rem.buf[j]);
              _tmp = j + 1 | 0;
              continue;
            } else {
              break;
            }
          }
        } else {
          const _bind$5 = _rem.len;
          let _tmp = 0;
          while (true) {
            const j = _tmp;
            if (j < _bind$5) {
              if (j < 0 || j >= _rem.len) {
                $panic();
              }
              _M0MPC15array5Array4pushGRPC16bigint6BigIntE(q, _M0IPC16bigint6BigIntPB3Neg3neg(_rem.buf[j]));
              _tmp = j + 1 | 0;
              continue;
            } else {
              break;
            }
          }
        }
        _M0MPC15array5Array4pushGRPB5ArrayGdEE(seq, _M0FP410yangyiding15cairn_2dmeasure3src4core18b__poly__normalize(q));
        i = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return seq;
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core18solve__real__roots(coeffs) {
    const _bind = coeffs.len;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < _bind) {
        if (i < 0 || i >= coeffs.len) {
          $panic();
        }
        const _p = coeffs.buf[i];
        if (!(_p >= _M0FPB18double__min__value && _p <= _M0FPB18double__max__value)) {
          return new _M0DTP410yangyiding15cairn_2dmeasure3src4core11SolveResult6SRFail(`系数必须是有限实数(第 ${_M0MPC13int3Int18to__string_2einner(i + 1 | 0, 10)} 个不是)`);
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    let deg = coeffs.len - 1 | 0;
    while (true) {
      let _tmp$2;
      if (deg >= 0) {
        const _bind$2 = deg;
        if (_bind$2 < 0 || _bind$2 >= coeffs.len) {
          $panic();
        }
        _tmp$2 = coeffs.buf[_bind$2] === 0;
      } else {
        _tmp$2 = false;
      }
      if (_tmp$2) {
        deg = deg - 1 | 0;
        continue;
      } else {
        break;
      }
    }
    if (deg < 0) {
      return _M0DTP410yangyiding15cairn_2dmeasure3src4core11SolveResult10SRIdentity__;
    }
    if (deg === 0) {
      return new _M0DTP410yangyiding15cairn_2dmeasure3src4core11SolveResult2SR(new _M0TPB5ArrayGdE([], 0));
    }
    if (deg > 5) {
      return new _M0DTP410yangyiding15cairn_2dmeasure3src4core11SolveResult6SRFail(`仅支持一至五次多项式,当前为 ${_M0MPC13int3Int18to__string_2einner(deg + 1 | 0, 10)} 次`);
    }
    const trimmed = new _M0TPB5ArrayGdE([], 0);
    const _bind$2 = deg;
    let _tmp$2 = 0;
    let _tmp$3 = 0 <= _bind$2;
    while (true) {
      const i = _tmp$2;
      const _more = _tmp$3;
      if (_more) {
        if (i < 0 || i >= coeffs.len) {
          $panic();
        }
        _M0MPC15array5Array4pushGdE(trimmed, coeffs.buf[i]);
        _tmp$2 = i + 1 | 0;
        _tmp$3 = i < _bind$2;
        continue;
      } else {
        break;
      }
    }
    const int_coeffs = _M0FP410yangyiding15cairn_2dmeasure3src4core21b__coeffs__to__bigint(trimmed);
    const poly = _M0FP410yangyiding15cairn_2dmeasure3src4core18b__poly__normalize(int_coeffs);
    if (poly.len === 0) {
      return _M0DTP410yangyiding15cairn_2dmeasure3src4core11SolveResult10SRIdentity__;
    }
    const _bind$3 = poly.len;
    let _tmp$4 = 0;
    while (true) {
      const i = _tmp$4;
      if (i < _bind$3) {
        if (i < 0 || i >= poly.len) {
          $panic();
        }
        if (_M0MPC16bigint6BigInt11bit__length(poly.buf[i]) > 200000) {
          return _M0FP410yangyiding15cairn_2dmeasure3src4core18solve__real__rootsN6constrS5519;
        }
        _tmp$4 = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    const seq = _M0FP410yangyiding15cairn_2dmeasure3src4core18b__sturm__sequence(poly);
    const n = poly.len - 1 | 0;
    if (n < 0 || n >= poly.len) {
      $panic();
    }
    const lc_abs = _M0MPC16bigint6BigInt3abs(poly.buf[n]);
    let max_abs = lc_abs;
    let _tmp$5 = 0;
    while (true) {
      const i = _tmp$5;
      if (i < n) {
        if (i < 0 || i >= poly.len) {
          $panic();
        }
        const v = _M0MPC16bigint6BigInt3abs(poly.buf[i]);
        if (_M0IPC16bigint6BigIntPB7Compare7compare(v, max_abs) > 0) {
          max_abs = v;
        }
        _tmp$5 = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    const bound = _M0IPC16bigint6BigIntPB3Add3add(_M0IPC16bigint6BigIntPB3Add3add(lc_abs, max_abs), _M0MPC16bigint6BigInt9from__int(1));
    const lo0 = _M0IPC16bigint6BigIntPB3Neg3neg(bound);
    const vlo0 = _M0FP410yangyiding15cairn_2dmeasure3src4core19b__sign__variations(seq, lo0, 0);
    const vhi0 = _M0FP410yangyiding15cairn_2dmeasure3src4core19b__sign__variations(seq, bound, 0);
    const total = vlo0 - vhi0 | 0;
    if (total < 0) {
      return _M0FP410yangyiding15cairn_2dmeasure3src4core18solve__real__rootsN6constrS5520;
    }
    if (total === 0) {
      return new _M0DTP410yangyiding15cairn_2dmeasure3src4core11SolveResult2SR(new _M0TPB5ArrayGdE([], 0));
    }
    const stack = new _M0TPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core9BIntervalE([], 0);
    _M0MPC15array5Array4pushGRPB5ArrayGdEE(stack, new _M0TP410yangyiding15cairn_2dmeasure3src4core9BInterval(lo0, bound, 0, vlo0, vhi0));
    const isolated = new _M0TPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core9BIntervalE([], 0);
    let iso_guard = 0;
    while (true) {
      if (stack.len > 0) {
        const _bind$4 = _M0MPC15array5Array3popGRP410yangyiding15cairn_2dmeasure3src4core9BIntervalE(stack);
        let iv;
        if (_bind$4 === undefined) {
          break;
        } else {
          const _Some = _bind$4;
          iv = _Some;
        }
        const cnt = iv.vlo - iv.vhi | 0;
        if (cnt <= 0) {
          continue;
        }
        if (cnt === 1) {
          _M0MPC15array5Array4pushGRPB5ArrayGdEE(isolated, iv);
          continue;
        }
        iso_guard = iso_guard + 1 | 0;
        if (iso_guard > 20000) {
          return _M0FP410yangyiding15cairn_2dmeasure3src4core18solve__real__rootsN6constrS5521;
        }
        if (_M0FP410yangyiding15cairn_2dmeasure3src4core26b__interval__small__enough(iv.lo, iv.hi, iv.shift, _M0FP410yangyiding15cairn_2dmeasure3src4core21b__solver__sep__scale)) {
          return _M0FP410yangyiding15cairn_2dmeasure3src4core18solve__real__rootsN6constrS5522;
        }
        const sum = _M0IPC16bigint6BigIntPB3Add3add(iv.lo, iv.hi);
        const ns = iv.shift + 1 | 0;
        const vmid = _M0FP410yangyiding15cairn_2dmeasure3src4core19b__sign__variations(seq, sum, ns);
        const nlo = _M0IPC16bigint6BigIntPB3Shl3shl(iv.lo, 1);
        const nhi = _M0IPC16bigint6BigIntPB3Shl3shl(iv.hi, 1);
        if ((vmid - iv.vhi | 0) > 0) {
          _M0MPC15array5Array4pushGRPB5ArrayGdEE(stack, new _M0TP410yangyiding15cairn_2dmeasure3src4core9BInterval(sum, nhi, ns, vmid, iv.vhi));
        }
        if ((iv.vlo - vmid | 0) > 0) {
          _M0MPC15array5Array4pushGRPB5ArrayGdEE(stack, new _M0TP410yangyiding15cairn_2dmeasure3src4core9BInterval(nlo, sum, ns, iv.vlo, vmid));
        }
        continue;
      } else {
        break;
      }
    }
    if (isolated.len !== total) {
      return _M0FP410yangyiding15cairn_2dmeasure3src4core18solve__real__rootsN6constrS5523;
    }
    const roots = new _M0TPB5ArrayGdE([], 0);
    let refine_guard = 0;
    const _bind$4 = isolated.len;
    let _tmp$6 = 0;
    while (true) {
      const idx = _tmp$6;
      if (idx < _bind$4) {
        if (idx < 0 || idx >= isolated.len) {
          $panic();
        }
        const iv = isolated.buf[idx];
        let lo = iv.lo;
        let hi = iv.hi;
        let shift = iv.shift;
        let vlo = iv.vlo;
        while (true) {
          if (!_M0FP410yangyiding15cairn_2dmeasure3src4core26b__interval__small__enough(lo, hi, shift, _M0FP410yangyiding15cairn_2dmeasure3src4core24b__solver__refine__scale)) {
            refine_guard = refine_guard + 1 | 0;
            if (refine_guard > 2000) {
              return _M0FP410yangyiding15cairn_2dmeasure3src4core18solve__real__rootsN6constrS5524;
            }
            const sum = _M0IPC16bigint6BigIntPB3Add3add(lo, hi);
            const ns = shift + 1 | 0;
            const vmid = _M0FP410yangyiding15cairn_2dmeasure3src4core19b__sign__variations(seq, sum, ns);
            if ((vlo - vmid | 0) > 0) {
              hi = sum;
              lo = _M0IPC16bigint6BigIntPB3Shl3shl(lo, 1);
            } else {
              lo = sum;
              hi = _M0IPC16bigint6BigIntPB3Shl3shl(hi, 1);
              vlo = vmid;
            }
            shift = ns;
            continue;
          } else {
            break;
          }
        }
        const mid_num = _M0IPC16bigint6BigIntPB3Add3add(lo, hi);
        let x = _M0FP410yangyiding15cairn_2dmeasure3src4core21b__dyadic__to__double(mid_num, shift + 1 | 0);
        const _p = x;
        if (!(_p >= _M0FPB18double__min__value && _p <= _M0FPB18double__max__value)) {
          return _M0FP410yangyiding15cairn_2dmeasure3src4core18solve__real__rootsN6constrS5525;
        }
        let _tmp$7;
        if (0 >= trimmed.len) {
          $panic();
        }
        if (trimmed.buf[0] === 0) {
          _tmp$7 = _M0MPC16bigint6BigInt12compare__int(lo, 0) <= 0 && _M0MPC16bigint6BigInt12compare__int(hi, 0) >= 0;
        } else {
          _tmp$7 = false;
        }
        if (_tmp$7) {
          x = 0;
        }
        if (x !== 0 && Math.abs(x) <= 9e+015) {
          const rnd = _M0MPC16double6Double5round(x);
          const ax = Math.abs(x);
          const scale = ax > 1 ? ax : 1;
          if (Math.abs(x - rnd) <= 1e-010 * scale) {
            if (_M0MPC16bigint6BigInt8is__zero(_M0FP410yangyiding15cairn_2dmeasure3src4core18b__poly__eval__int(poly, $i64_trunc_f64(rnd)))) {
              x = rnd;
            }
          }
        }
        const _bind$5 = _M0FP410yangyiding15cairn_2dmeasure3src4core17b__eval__abs__sum(trimmed, x);
        const _residual = _bind$5._0;
        const _abs_sum = _bind$5._1;
        if (!(_residual >= _M0FPB18double__min__value && _residual <= _M0FPB18double__max__value) || !(_abs_sum >= _M0FPB18double__min__value && _abs_sum <= _M0FPB18double__max__value)) {
          return _M0FP410yangyiding15cairn_2dmeasure3src4core18solve__real__rootsN6constrS5526;
        }
        const limit = 1e-009 * (_abs_sum > 1 ? _abs_sum : 1);
        if (Math.abs(_residual) > limit) {
          return new _M0DTP410yangyiding15cairn_2dmeasure3src4core11SolveResult6SRFail(`残差验证失败:多项式可能病态(残差 ${String(_residual)} 超过容限 ${String(limit)})`);
        }
        _M0MPC15array5Array4pushGdE(roots, x);
        _tmp$6 = idx + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    _M0MPC15array5Array4sortGdE(roots);
    const out = new _M0TPB5ArrayGdE([], 0);
    const _bind$5 = roots.len;
    let _tmp$7 = 0;
    while (true) {
      const i = _tmp$7;
      if (i < _bind$5) {
        let _tmp$8;
        if (out.len === 0) {
          _tmp$8 = true;
        } else {
          const _bind$6 = out.len - 1 | 0;
          if (_bind$6 < 0 || _bind$6 >= out.len) {
            $panic();
          }
          const _tmp$9 = out.buf[_bind$6];
          if (i < 0 || i >= roots.len) {
            $panic();
          }
          _tmp$8 = _tmp$9 !== roots.buf[i];
        }
        if (_tmp$8) {
          if (i < 0 || i >= roots.len) {
            $panic();
          }
          _M0MPC15array5Array4pushGdE(out, roots.buf[i]);
        }
        _tmp$7 = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return new _M0DTP410yangyiding15cairn_2dmeasure3src4core11SolveResult2SR(out);
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core13sort__doubles(a) {
    const out = new _M0TPB5ArrayGdE([], 0);
    const _bind = a.len;
    const _bind$2 = a.buf;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind) {
        const x = _bind$2[_];
        _M0MPC15array5Array4pushGdE(out, x);
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    const _bind$3 = out.len;
    let _tmp$2 = 1;
    while (true) {
      const i = _tmp$2;
      if (i < _bind$3) {
        if (i < 0 || i >= out.len) {
          $panic();
        }
        const key = out.buf[i];
        let j = i - 1 | 0;
        while (true) {
          let _tmp$3;
          if (j >= 0) {
            const _bind$4 = j;
            if (_bind$4 < 0 || _bind$4 >= out.len) {
              $panic();
            }
            _tmp$3 = out.buf[_bind$4] > key;
          } else {
            _tmp$3 = false;
          }
          if (_tmp$3) {
            const _bind$4 = j + 1 | 0;
            const _bind$5 = j;
            if (_bind$5 < 0 || _bind$5 >= out.len) {
              $panic();
            }
            const _bind$6 = out.buf[_bind$5];
            if (_bind$4 < 0 || _bind$4 >= out.len) {
              $panic();
            }
            out.buf[_bind$4] = _bind$6;
            j = j - 1 | 0;
            continue;
          } else {
            break;
          }
        }
        const _bind$4 = j + 1 | 0;
        if (_bind$4 < 0 || _bind$4 >= out.len) {
          $panic();
        }
        out.buf[_bind$4] = key;
        _tmp$2 = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return out;
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core6m__neg(a) {
    const _bind = [];
    const src = _M0MPB3Map3MapGsdE(new _M0TPB9ArrayViewGUsdEE(_bind, 0, 0), undefined);
    const _it = _M0MPB3Map4iterGsdE(a.sources);
    while (true) {
      const _bind$2 = _M0MPB4Iter4nextGUsRPC14json4JsonEE(_it);
      if (_bind$2 === undefined) {
        break;
      } else {
        const _Some = _bind$2;
        const _x = _Some;
        const _k = _x._0;
        const _v = _x._1;
        _M0MPB3Map3setGsdE(src, _k, -_v);
        continue;
      }
    }
    return new _M0TP410yangyiding15cairn_2dmeasure3src4core7Measure(-a.center_canonical, a.sigma_canonical, _M0FP410yangyiding15cairn_2dmeasure3src4core26b__fold__if__dimensionless(_M0MPC15array5Array4copyGRP410yangyiding15cairn_2dmeasure3src4core8UnitAtomE(a.unit)), src);
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core9neg__vals(ctx, v, span) {
    switch (v.$tag) {
      case 0: {
        const _VInt = v;
        const _i = _VInt._0;
        return BigInt.asUintN(64, _i) === BigInt.asUintN(64, 9223372036854775808n) ? new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "domain", span, "整数溢出", "")) : new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0DTP410yangyiding15cairn_2dmeasure3src4core5Value4VInt(BigInt.asUintN(64, -_i)));
      }
      case 1: {
        const _VReal = v;
        const _d = _VReal._0;
        return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0DTP410yangyiding15cairn_2dmeasure3src4core5Value5VReal(-_d));
      }
      case 2: {
        const _VMeasure = v;
        const _m = _VMeasure._0;
        return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0DTP410yangyiding15cairn_2dmeasure3src4core5Value8VMeasure(_M0FP410yangyiding15cairn_2dmeasure3src4core6m__neg(_m)));
      }
      case 3: {
        const _VSeq = v;
        const _items = _VSeq._0;
        const out = new _M0TPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core5ValueE([], 0);
        const _bind = _items.len;
        const _bind$2 = _items.buf;
        let _tmp = 0;
        while (true) {
          const _ = _tmp;
          if (_ < _bind) {
            const it = _bind$2[_];
            const _bind$3 = _M0FP410yangyiding15cairn_2dmeasure3src4core9neg__vals(ctx, it, span);
            if (_bind$3.$tag === 0) {
              const _Err = _bind$3;
              const _d$2 = _Err._0;
              return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d$2);
            } else {
              const _Ok = _bind$3;
              const _x = _Ok._0;
              _M0MPC15array5Array4pushGRPB5ArrayGdEE(out, _x);
            }
            _tmp = _ + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0DTP410yangyiding15cairn_2dmeasure3src4core5Value4VSeq(out));
      }
      default: {
        return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "params", span, "公式名不能参与运算", ""));
      }
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core13expr__to__src(e) {
    switch (e.$tag) {
      case 0: {
        const _ELitInt = e;
        return _ELitInt._1;
      }
      case 1: {
        const _ELitReal = e;
        return _ELitReal._1;
      }
      case 2: {
        const _EMeasure = e;
        const _sig = _EMeasure._1;
        const _ct = _EMeasure._2;
        const _st = _EMeasure._3;
        const _atoms = _EMeasure._4;
        let s = _ct;
        if (_sig.$tag === 1) {
          const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
          _M0MPB13StringBuilder13write__objectGsE(_string_builder, s);
          const _p = " ± ";
          _string_builder.val = `${_string_builder.val}${_p}`;
          _M0MPB13StringBuilder13write__objectGsE(_string_builder, _st);
          s = _string_builder.val;
        }
        if (_atoms.len > 0) {
          const ud = _M0FP410yangyiding15cairn_2dmeasure3src4core13unit__display(_atoms);
          if (ud.length > 0) {
            const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
            _M0MPB13StringBuilder13write__objectGsE(_string_builder, s);
            const _p = " ";
            _string_builder.val = `${_string_builder.val}${_p}`;
            _M0MPB13StringBuilder13write__objectGsE(_string_builder, ud);
            s = _string_builder.val;
          }
        }
        return s;
      }
      case 3: {
        const _EVar = e;
        return _EVar._0;
      }
      case 4: {
        const _ECall = e;
        const _n = _ECall._0;
        const _args = _ECall._1;
        const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        _M0MPB13StringBuilder13write__objectGsE(_string_builder, _n);
        const _p = "[";
        _string_builder.val = `${_string_builder.val}${_p}`;
        const _p$2 = _M0MPC15array5Array20unsafe__make__uninitGlE(_args.len);
        const _p$3 = _args.len;
        const _p$4 = _args.buf;
        let _tmp = 0;
        while (true) {
          const _p$5 = _tmp;
          if (_p$5 < _p$3) {
            const _p$6 = _p$4[_p$5];
            const _p$7 = _M0FP410yangyiding15cairn_2dmeasure3src4core13expr__to__src(_p$6);
            _p$2.buf[_p$5] = _p$7;
            _tmp = _p$5 + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        _M0MPB13StringBuilder13write__objectGsE(_string_builder, _M0FP410yangyiding15cairn_2dmeasure3src4core9join__str(_p$2, ","));
        const _p$5 = "]";
        _string_builder.val = `${_string_builder.val}${_p$5}`;
        return _string_builder.val;
      }
      case 5: {
        const _EBinop = e;
        const _op = _EBinop._0;
        const _l = _EBinop._1;
        const _r = _EBinop._2;
        const _string_builder$2 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        _M0MPB13StringBuilder13write__objectGsE(_string_builder$2, _M0FP410yangyiding15cairn_2dmeasure3src4core9atom__src(_l));
        const _p$6 = " ";
        _string_builder$2.val = `${_string_builder$2.val}${_p$6}`;
        _M0MPB13StringBuilder13write__objectGsE(_string_builder$2, _op);
        const _p$7 = " ";
        _string_builder$2.val = `${_string_builder$2.val}${_p$7}`;
        _M0MPB13StringBuilder13write__objectGsE(_string_builder$2, _M0FP410yangyiding15cairn_2dmeasure3src4core9atom__src(_r));
        return _string_builder$2.val;
      }
      case 6: {
        const _ENeg = e;
        const _x = _ENeg._0;
        const _string_builder$3 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        const _p$8 = "-";
        _string_builder$3.val = `${_string_builder$3.val}${_p$8}`;
        _M0MPB13StringBuilder13write__objectGsE(_string_builder$3, _M0FP410yangyiding15cairn_2dmeasure3src4core9atom__src(_x));
        return _string_builder$3.val;
      }
      case 7: {
        const _ERange = e;
        const _l$2 = _ERange._0;
        const _r$2 = _ERange._1;
        const _s = _ERange._2;
        const _string_builder$4 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        _M0MPB13StringBuilder13write__objectGsE(_string_builder$4, _M0FP410yangyiding15cairn_2dmeasure3src4core9atom__src(_l$2));
        const _p$9 = "..";
        _string_builder$4.val = `${_string_builder$4.val}${_p$9}`;
        _M0MPB13StringBuilder13write__objectGsE(_string_builder$4, _M0FP410yangyiding15cairn_2dmeasure3src4core9atom__src(_r$2));
        const base = _string_builder$4.val;
        if (_s === undefined) {
          return base;
        } else {
          const _Some = _s;
          const _se = _Some;
          const _string_builder$5 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
          _M0MPB13StringBuilder13write__objectGsE(_string_builder$5, base);
          const _p$10 = "..";
          _string_builder$5.val = `${_string_builder$5.val}${_p$10}`;
          _M0MPB13StringBuilder13write__objectGsE(_string_builder$5, _M0FP410yangyiding15cairn_2dmeasure3src4core9atom__src(_se));
          return _string_builder$5.val;
        }
      }
      case 8: {
        const _EEq = e;
        const _l$3 = _EEq._0;
        const _r$3 = _EEq._1;
        const _string_builder$5 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        _M0MPB13StringBuilder13write__objectGsE(_string_builder$5, _M0FP410yangyiding15cairn_2dmeasure3src4core9atom__src(_l$3));
        const _p$10 = " == ";
        _string_builder$5.val = `${_string_builder$5.val}${_p$10}`;
        _M0MPB13StringBuilder13write__objectGsE(_string_builder$5, _M0FP410yangyiding15cairn_2dmeasure3src4core9atom__src(_r$3));
        return _string_builder$5.val;
      }
      default: {
        const _EGroup = e;
        const _x$2 = _EGroup._0;
        const _string_builder$6 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        const _p$11 = "(";
        _string_builder$6.val = `${_string_builder$6.val}${_p$11}`;
        _M0MPB13StringBuilder13write__objectGsE(_string_builder$6, _M0FP410yangyiding15cairn_2dmeasure3src4core13expr__to__src(_x$2));
        const _p$12 = ")";
        _string_builder$6.val = `${_string_builder$6.val}${_p$12}`;
        return _string_builder$6.val;
      }
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core9atom__src(e) {
    switch (e.$tag) {
      case 5: {
        const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        const _p = "(";
        _string_builder.val = `${_string_builder.val}${_p}`;
        _M0MPB13StringBuilder13write__objectGsE(_string_builder, _M0FP410yangyiding15cairn_2dmeasure3src4core13expr__to__src(e));
        const _p$2 = ")";
        _string_builder.val = `${_string_builder.val}${_p$2}`;
        return _string_builder.val;
      }
      case 6: {
        const _string_builder$2 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        const _p$3 = "(";
        _string_builder$2.val = `${_string_builder$2.val}${_p$3}`;
        _M0MPB13StringBuilder13write__objectGsE(_string_builder$2, _M0FP410yangyiding15cairn_2dmeasure3src4core13expr__to__src(e));
        const _p$4 = ")";
        _string_builder$2.val = `${_string_builder$2.val}${_p$4}`;
        return _string_builder$2.val;
      }
      case 8: {
        const _string_builder$3 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        const _p$5 = "(";
        _string_builder$3.val = `${_string_builder$3.val}${_p$5}`;
        _M0MPB13StringBuilder13write__objectGsE(_string_builder$3, _M0FP410yangyiding15cairn_2dmeasure3src4core13expr__to__src(e));
        const _p$6 = ")";
        _string_builder$3.val = `${_string_builder$3.val}${_p$6}`;
        return _string_builder$3.val;
      }
      case 7: {
        const _string_builder$4 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        const _p$7 = "(";
        _string_builder$4.val = `${_string_builder$4.val}${_p$7}`;
        _M0MPB13StringBuilder13write__objectGsE(_string_builder$4, _M0FP410yangyiding15cairn_2dmeasure3src4core13expr__to__src(e));
        const _p$8 = ")";
        _string_builder$4.val = `${_string_builder$4.val}${_p$8}`;
        return _string_builder$4.val;
      }
      default: {
        return _M0FP410yangyiding15cairn_2dmeasure3src4core13expr__to__src(e);
      }
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core13suggest__call(call_name, args, bad_index, fix) {
    const parts = new _M0TPB5ArrayGsE([], 0);
    const _bind = args.len;
    let _tmp = 0;
    while (true) {
      const i = _tmp;
      if (i < _bind) {
        if (i === bad_index) {
          _M0MPC15array5Array4pushGRPB5ArrayGdEE(parts, fix);
        } else {
          if (i < 0 || i >= args.len) {
            $panic();
          }
          _M0MPC15array5Array4pushGRPB5ArrayGdEE(parts, _M0FP410yangyiding15cairn_2dmeasure3src4core13expr__to__src(args.buf[i]));
        }
        _tmp = i + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
    const _p = "试试 ";
    _string_builder.val = `${_string_builder.val}${_p}`;
    _M0MPB13StringBuilder13write__objectGsE(_string_builder, call_name);
    const _p$2 = "[";
    _string_builder.val = `${_string_builder.val}${_p$2}`;
    _M0MPB13StringBuilder13write__objectGsE(_string_builder, _M0FP410yangyiding15cairn_2dmeasure3src4core9join__str(parts, ","));
    const _p$3 = "]";
    _string_builder.val = `${_string_builder.val}${_p$3}`;
    return _string_builder.val;
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core13call__formula(ctx, name, args, span, scope, writeback) {
    const _bind = _M0FP410yangyiding15cairn_2dmeasure3src4core16resolve__formula(ctx, name);
    let def;
    if (_bind === undefined) {
      const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
      const _p = "未定义的名称 ";
      _string_builder.val = `${_string_builder.val}${_p}`;
      _M0MPB13StringBuilder13write__objectGsE(_string_builder, name);
      return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "undefined", span, _string_builder.val, ""));
    } else {
      const _Some = _bind;
      def = _Some;
    }
    if (args.len !== def.params.len) {
      const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
      _M0MPB13StringBuilder13write__objectGsE(_string_builder, name);
      const _p = " 需要 ";
      _string_builder.val = `${_string_builder.val}${_p}`;
      _M0MPB13StringBuilder13write__objectGiE(_string_builder, def.params.len);
      const _p$2 = " 个参数,收到 ";
      _string_builder.val = `${_string_builder.val}${_p$2}`;
      _M0MPB13StringBuilder13write__objectGiE(_string_builder, args.len);
      const _p$3 = " 个";
      _string_builder.val = `${_string_builder.val}${_p$3}`;
      return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "params", span, _string_builder.val, ""));
    }
    if (def.outputs.len > 0 && !writeback) {
      const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
      const _p = "试试单独一行:";
      _string_builder.val = `${_string_builder.val}${_p}`;
      _M0MPB13StringBuilder13write__objectGsE(_string_builder, name);
      const _p$2 = "[…]";
      _string_builder.val = `${_string_builder.val}${_p$2}`;
      return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "params", span, "带回写的公式调用只能作为独立语句", _string_builder.val));
    }
    const out_slots = new _M0TPB5ArrayGsE([], 0);
    const _bind$2 = def.params.len;
    let _tmp = 0;
    while (true) {
      const pi = _tmp;
      if (pi < _bind$2) {
        const _tmp$2 = def.outputs;
        const _bind$3 = def.params;
        if (pi < 0 || pi >= _bind$3.len) {
          $panic();
        }
        if (_M0MPC15array5Array8containsGsE(_tmp$2, _bind$3.buf[pi])) {
          if (pi < 0 || pi >= args.len) {
            $panic();
          }
          const a = args.buf[pi];
          const bare = _M0FP410yangyiding15cairn_2dmeasure3src4core12strip__group(a);
          if (bare.$tag === 3) {
            const _EVar = bare;
            const _vn = _EVar._0;
            const _bind$4 = _M0FP410yangyiding15cairn_2dmeasure3src4core14reserved__kind(_vn);
            if (_bind$4 === undefined) {
            } else {
              const _tmp$3 = _M0FP410yangyiding15cairn_2dmeasure3src4core8span__of(a);
              const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
              const _p = "输出位置需要变量名,";
              _string_builder.val = `${_string_builder.val}${_p}`;
              const _bind$5 = def.outputs;
              const _bind$6 = out_slots.len;
              if (_bind$6 < 0 || _bind$6 >= _bind$5.len) {
                $panic();
              }
              _M0MPB13StringBuilder13write__objectGsE(_string_builder, _M0FP410yangyiding15cairn_2dmeasure3src4core13suggest__call(name, args, pi, _bind$5.buf[_bind$6]));
              return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "params", _tmp$3, _string_builder.val, ""));
            }
            const _bind$5 = _M0FP410yangyiding15cairn_2dmeasure3src4core16resolve__formula(ctx, _vn);
            if (_bind$5 === undefined) {
            } else {
              const _tmp$3 = _M0FP410yangyiding15cairn_2dmeasure3src4core8span__of(a);
              const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
              const _p = "输出位置需要变量名,";
              _string_builder.val = `${_string_builder.val}${_p}`;
              const _bind$6 = def.outputs;
              const _bind$7 = out_slots.len;
              if (_bind$7 < 0 || _bind$7 >= _bind$6.len) {
                $panic();
              }
              _M0MPB13StringBuilder13write__objectGsE(_string_builder, _M0FP410yangyiding15cairn_2dmeasure3src4core13suggest__call(name, args, pi, _bind$6.buf[_bind$7]));
              return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "params", _tmp$3, _string_builder.val, ""));
            }
            _M0MPC15array5Array4pushGRPB5ArrayGdEE(out_slots, _vn);
          } else {
            let fix;
            if (out_slots.len < def.outputs.len) {
              const _bind$4 = def.outputs;
              const _bind$5 = out_slots.len;
              if (_bind$5 < 0 || _bind$5 >= _bind$4.len) {
                $panic();
              }
              fix = _bind$4.buf[_bind$5];
            } else {
              fix = "?";
            }
            const _tmp$3 = _M0FP410yangyiding15cairn_2dmeasure3src4core8span__of(a);
            const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
            const _p = "输出位置需要变量名,";
            _string_builder.val = `${_string_builder.val}${_p}`;
            _M0MPB13StringBuilder13write__objectGsE(_string_builder, _M0FP410yangyiding15cairn_2dmeasure3src4core13suggest__call(name, args, pi, fix));
            return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "params", _tmp$3, _string_builder.val, ""));
          }
        }
        _tmp = pi + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    const in_vals = new _M0TPB5ArrayGORP410yangyiding15cairn_2dmeasure3src4core5ValueE([], 0);
    const _bind$3 = def.params.len;
    let _tmp$2 = 0;
    while (true) {
      const pi = _tmp$2;
      if (pi < _bind$3) {
        const _tmp$3 = def.outputs;
        const _bind$4 = def.params;
        if (pi < 0 || pi >= _bind$4.len) {
          $panic();
        }
        if (_M0MPC15array5Array8containsGsE(_tmp$3, _bind$4.buf[pi])) {
          _M0MPC15array5Array4pushGRPC16bigint6BigIntE(in_vals, undefined);
        } else {
          if (pi < 0 || pi >= args.len) {
            $panic();
          }
          const a = args.buf[pi];
          const _bind$5 = _M0FP410yangyiding15cairn_2dmeasure3src4core12strip__group(a);
          let v;
          if (_bind$5.$tag === 7) {
            const _ERange = _bind$5;
            const _l = _ERange._0;
            const _r = _ERange._1;
            const _s = _ERange._2;
            const _rsp = _ERange._3;
            const _bind$6 = _M0FP410yangyiding15cairn_2dmeasure3src4core13expand__range(ctx, _l, _r, _s, _rsp, scope);
            if (_bind$6.$tag === 0) {
              const _Err = _bind$6;
              const _d = _Err._0;
              return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
            } else {
              const _Ok = _bind$6;
              const _idxs = _Ok._0;
              const items = new _M0TPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core5ValueE([], 0);
              const _bind$7 = _idxs.len;
              const _bind$8 = _idxs.buf;
              let _tmp$4 = 0;
              while (true) {
                const _ = _tmp$4;
                if (_ < _bind$7) {
                  const i = _bind$8[_];
                  _M0MPC15array5Array4pushGRPB5ArrayGdEE(items, new _M0DTP410yangyiding15cairn_2dmeasure3src4core5Value4VInt(i));
                  _tmp$4 = _ + 1 | 0;
                  continue;
                } else {
                  break;
                }
              }
              v = new _M0DTP410yangyiding15cairn_2dmeasure3src4core5Value4VSeq(items);
            }
          } else {
            const _bind$6 = _M0FP410yangyiding15cairn_2dmeasure3src4core10eval__expr(ctx, a, scope);
            if (_bind$6.$tag === 0) {
              const _Err = _bind$6;
              const _d = _Err._0;
              return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
            } else {
              const _Ok = _bind$6;
              v = _Ok._0;
            }
          }
          _M0MPC15array5Array4pushGRPC16bigint6BigIntE(in_vals, v);
        }
        _tmp$2 = pi + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    let seq_len = 1;
    let has_seq = false;
    let first_len = 0;
    const _bind$4 = def.params.len;
    let _tmp$3 = 0;
    while (true) {
      const pi = _tmp$3;
      if (pi < _bind$4) {
        if (pi < 0 || pi >= in_vals.len) {
          $panic();
        }
        const _bind$5 = in_vals.buf[pi];
        if (_bind$5 === undefined) {
        } else {
          const _Some = _bind$5;
          const _x = _Some;
          if (_x.$tag === 3) {
            const _VSeq = _x;
            const _items = _VSeq._0;
            if (!has_seq) {
              has_seq = true;
              first_len = _items.len;
              seq_len = _items.len;
            } else {
              if (_items.len !== first_len) {
                const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
                const _p = "序列长度不匹配:长度 ";
                _string_builder.val = `${_string_builder.val}${_p}`;
                _M0MPB13StringBuilder13write__objectGiE(_string_builder, first_len);
                const _p$2 = " 与 ";
                _string_builder.val = `${_string_builder.val}${_p$2}`;
                _M0MPB13StringBuilder13write__objectGiE(_string_builder, _items.len);
                const _p$3 = " 不能逐项配对";
                _string_builder.val = `${_string_builder.val}${_p$3}`;
                return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "params", span, _string_builder.val, ""));
              }
            }
          }
        }
        _tmp$3 = pi + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    if (seq_len > 10000) {
      return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "limit", span, "遍历展开超过 10000 项上限", ""));
    }
    if (_M0MPC15array5Array8containsGsE(ctx.path, name)) {
      const b = _M0MPB13StringBuilder21StringBuilder_2einner(8);
      const _bind$5 = ctx.path;
      const _bind$6 = _bind$5.len;
      const _bind$7 = _bind$5.buf;
      let _tmp$4 = 0;
      while (true) {
        const i = _tmp$4;
        if (i < _bind$6) {
          const nm = _bind$7[i];
          if (i > 0) {
            const _p = " → ";
            b.val = `${b.val}${_p}`;
          }
          b.val = `${b.val}${nm}`;
          _tmp$4 = i + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      const _p = " → ";
      b.val = `${b.val}${_p}`;
      b.val = `${b.val}${name}`;
      const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
      const _p$2 = "检测到递归调用:";
      _string_builder.val = `${_string_builder.val}${_p$2}`;
      _M0MPB13StringBuilder13write__objectGsE(_string_builder, b.val);
      return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "limit", span, _string_builder.val, ""));
    }
    if (ctx.depth >= 64) {
      return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "limit", span, "公式展开深度超过上限 64", ""));
    }
    ctx.depth = ctx.depth + 1 | 0;
    _M0MPC15array5Array4pushGRPB5ArrayGdEE(ctx.path, name);
    const item_vals = new _M0TPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core5ValueE([], 0);
    const item_writes = new _M0TPB5ArrayGRPB5ArrayGUsRP410yangyiding15cairn_2dmeasure3src4core5ValueEEE([], 0);
    let item = 0;
    let failed = undefined;
    while (true) {
      if (item < seq_len) {
        const _bind$5 = _M0FP410yangyiding15cairn_2dmeasure3src4core15broadcast__item(ctx, def, args, in_vals, has_seq, item);
        if (_bind$5.$tag === 0) {
          const _Err = _bind$5;
          const _d = _Err._0;
          failed = _d;
          item = seq_len;
        } else {
          const _Ok = _bind$5;
          const _x = _Ok._0;
          const _v = _x._0;
          const _ws = _x._1;
          ctx.serial = ctx.serial + 1 | 0;
          _M0MPC15array5Array4pushGRPB5ArrayGdEE(item_vals, _v);
          _M0MPC15array5Array4pushGRPB5ArrayGdEE(item_writes, _ws);
          item = item + 1 | 0;
        }
        continue;
      } else {
        break;
      }
    }
    ctx.depth = ctx.depth - 1 | 0;
    _M0MPC15array5Array3popGRP410yangyiding15cairn_2dmeasure3src4core9BIntervalE(ctx.path);
    const _bind$5 = failed;
    if (_bind$5 === undefined) {
      if (writeback) {
        const _bind$6 = item_writes.len;
        let _tmp$4 = 0;
        while (true) {
          const wi = _tmp$4;
          if (wi < _bind$6) {
            if (wi < 0 || wi >= item_writes.len) {
              $panic();
            }
            const ws = item_writes.buf[wi];
            const _bind$7 = ws.len;
            const _bind$8 = ws.buf;
            let _tmp$5 = 0;
            while (true) {
              const _ = _tmp$5;
              if (_ < _bind$7) {
                const pair = _bind$8[_];
                const pname = pair._0;
                const v = pair._1;
                let slot = "";
                let found = false;
                const _bind$9 = def.outputs.len;
                let _tmp$6 = 0;
                while (true) {
                  const oi = _tmp$6;
                  if (oi < _bind$9) {
                    let _tmp$7;
                    const _bind$10 = def.outputs;
                    if (oi < 0 || oi >= _bind$10.len) {
                      $panic();
                    }
                    if (_bind$10.buf[oi] === pname) {
                      _tmp$7 = oi < out_slots.len;
                    } else {
                      _tmp$7 = false;
                    }
                    if (_tmp$7) {
                      if (oi < 0 || oi >= out_slots.len) {
                        $panic();
                      }
                      slot = out_slots.buf[oi];
                      found = true;
                    }
                    _tmp$6 = oi + 1 | 0;
                    continue;
                  } else {
                    break;
                  }
                }
                if (slot.length > 0) {
                  const merged = item_writes.len > 1;
                  if (merged) {
                    _L: {
                      _L$2: {
                        const _bind$10 = _M0MPB3Map3getGsRP410yangyiding15cairn_2dmeasure3src4core5ValueE(ctx.env, slot);
                        if (_bind$10 === undefined) {
                          break _L$2;
                        } else {
                          const _Some = _bind$10;
                          const _x = _Some;
                          if (_x.$tag === 3) {
                            const _VSeq = _x;
                            const _prev = _VSeq._0;
                            const arr = new _M0TPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core5ValueE([], 0);
                            const _bind$11 = _prev.len;
                            const _bind$12 = _prev.buf;
                            let _tmp$7 = 0;
                            while (true) {
                              const _$2 = _tmp$7;
                              if (_$2 < _bind$11) {
                                const x = _bind$12[_$2];
                                _M0MPC15array5Array4pushGRPB5ArrayGdEE(arr, x);
                                _tmp$7 = _$2 + 1 | 0;
                                continue;
                              } else {
                                break;
                              }
                            }
                            _M0MPC15array5Array4pushGRPB5ArrayGdEE(arr, v);
                            _M0MPB3Map3setGsRP410yangyiding15cairn_2dmeasure3src4core5ValueE(ctx.env, slot, new _M0DTP410yangyiding15cairn_2dmeasure3src4core5Value4VSeq(arr));
                          } else {
                            break _L$2;
                          }
                        }
                        break _L;
                      }
                      _M0MPB3Map3setGsRP410yangyiding15cairn_2dmeasure3src4core5ValueE(ctx.env, slot, new _M0DTP410yangyiding15cairn_2dmeasure3src4core5Value4VSeq(new _M0TPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core5ValueE([v], 1)));
                    }
                  } else {
                    _M0MPB3Map3setGsRP410yangyiding15cairn_2dmeasure3src4core5ValueE(ctx.env, slot, v);
                  }
                }
                _tmp$5 = _ + 1 | 0;
                continue;
              } else {
                break;
              }
            }
            _tmp$4 = wi + 1 | 0;
            continue;
          } else {
            break;
          }
        }
      }
      let result;
      if (item_vals.len === 1) {
        if (0 >= item_vals.len) {
          $panic();
        }
        result = item_vals.buf[0];
      } else {
        result = new _M0DTP410yangyiding15cairn_2dmeasure3src4core5Value4VSeq(item_vals);
      }
      return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(result);
    } else {
      const _Some = _bind$5;
      const _d = _Some;
      if (seq_len > 1) {
        const real = item_writes.len + 1 | 0;
        let hint;
        if (_d.hint.length > 0) {
          const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
          _M0MPB13StringBuilder13write__objectGsE(_string_builder, _d.hint);
          const _p = ";第 ";
          _string_builder.val = `${_string_builder.val}${_p}`;
          _M0MPB13StringBuilder13write__objectGiE(_string_builder, real);
          const _p$2 = " 项";
          _string_builder.val = `${_string_builder.val}${_p$2}`;
          hint = _string_builder.val;
        } else {
          const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
          const _p = "第 ";
          _string_builder.val = `${_string_builder.val}${_p}`;
          _M0MPB13StringBuilder13write__objectGiE(_string_builder, real);
          const _p$2 = " 项";
          _string_builder.val = `${_string_builder.val}${_p$2}`;
          hint = _string_builder.val;
        }
        return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(new _M0TP410yangyiding15cairn_2dmeasure3src4core10Diagnostic(_d.code, _d.cell, _d.line, _d.col_start, _d.col_end, _d.message, hint));
      } else {
        return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
      }
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core15broadcast__item(ctx, def, _args, in_vals, has_seq, item) {
    const _bind = [];
    const scope = _M0MPB3Map3MapGsRP410yangyiding15cairn_2dmeasure3src4core5ValueE(new _M0TPB9ArrayViewGUsRP410yangyiding15cairn_2dmeasure3src4core5ValueEE(_bind, 0, 0), undefined);
    const _bind$2 = def.params.len;
    let _tmp = 0;
    while (true) {
      const pi = _tmp;
      if (pi < _bind$2) {
        _L: {
          const _tmp$2 = def.outputs;
          const _bind$3 = def.params;
          if (pi < 0 || pi >= _bind$3.len) {
            $panic();
          }
          if (_M0MPC15array5Array8containsGsE(_tmp$2, _bind$3.buf[pi])) {
            break _L;
          }
          if (pi < 0 || pi >= in_vals.len) {
            $panic();
          }
          const _bind$4 = in_vals.buf[pi];
          if (_bind$4 === undefined) {
          } else {
            const _Some = _bind$4;
            const _x = _Some;
            if (_x.$tag === 3) {
              const _VSeq = _x;
              const _items = _VSeq._0;
              if (has_seq && item < _items.len) {
                const _bind$5 = def.params;
                if (pi < 0 || pi >= _bind$5.len) {
                  $panic();
                }
                const _tmp$3 = _bind$5.buf[pi];
                if (item < 0 || item >= _items.len) {
                  $panic();
                }
                _M0MPB3Map3setGsRP410yangyiding15cairn_2dmeasure3src4core5ValueE(scope, _tmp$3, _items.buf[item]);
              }
            } else {
              const _bind$5 = def.params;
              if (pi < 0 || pi >= _bind$5.len) {
                $panic();
              }
              _M0MPB3Map3setGsRP410yangyiding15cairn_2dmeasure3src4core5ValueE(scope, _bind$5.buf[pi], _x);
            }
          }
          break _L;
        }
        _tmp = pi + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return _M0FP410yangyiding15cairn_2dmeasure3src4core16eval__body__stmt(ctx, def.body, scope);
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core16eval__body__stmt(ctx, stmt, scope) {
    switch (stmt.$tag) {
      case 0: {
        const _SAssign = stmt;
        const _name = _SAssign._0;
        const _e = _SAssign._1;
        const _bind = _M0FP410yangyiding15cairn_2dmeasure3src4core10eval__expr(ctx, _e, scope);
        if (_bind.$tag === 0) {
          const _Err = _bind;
          const _d = _Err._0;
          return new _M0DTPB6ResultGURP410yangyiding15cairn_2dmeasure3src4core5ValueRPB5ArrayGUsRP410yangyiding15cairn_2dmeasure3src4core5ValueEEERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
        } else {
          const _Ok = _bind;
          const _v = _Ok._0;
          const writes = new _M0TPB5ArrayGUsRP410yangyiding15cairn_2dmeasure3src4core5ValueEE([{ _0: _name, _1: _v }], 1);
          return new _M0DTPB6ResultGURP410yangyiding15cairn_2dmeasure3src4core5ValueRPB5ArrayGUsRP410yangyiding15cairn_2dmeasure3src4core5ValueEEERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok({ _0: _v, _1: writes });
        }
      }
      case 2: {
        const _SExpr = stmt;
        const _e$2 = _SExpr._0;
        const _bind$2 = _M0FP410yangyiding15cairn_2dmeasure3src4core10eval__expr(ctx, _e$2, scope);
        if (_bind$2.$tag === 0) {
          const _Err = _bind$2;
          const _d = _Err._0;
          return new _M0DTPB6ResultGURP410yangyiding15cairn_2dmeasure3src4core5ValueRPB5ArrayGUsRP410yangyiding15cairn_2dmeasure3src4core5ValueEEERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
        } else {
          const _Ok = _bind$2;
          const _v = _Ok._0;
          return new _M0DTPB6ResultGURP410yangyiding15cairn_2dmeasure3src4core5ValueRPB5ArrayGUsRP410yangyiding15cairn_2dmeasure3src4core5ValueEEERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok({ _0: _v, _1: new _M0TPB5ArrayGUsRP410yangyiding15cairn_2dmeasure3src4core5ValueEE([], 0) });
        }
      }
      default: {
        return new _M0DTPB6ResultGURP410yangyiding15cairn_2dmeasure3src4core5ValueRPB5ArrayGUsRP410yangyiding15cairn_2dmeasure3src4core5ValueEEERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok({ _0: _M0FP410yangyiding15cairn_2dmeasure3src4core16eval__body__stmtN6constrS5853, _1: new _M0TPB5ArrayGUsRP410yangyiding15cairn_2dmeasure3src4core5ValueEE([], 0) });
      }
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core10eval__expr(ctx, e, scope) {
    let _tmp = e;
    _L: while (true) {
      const e$2 = _tmp;
      switch (e$2.$tag) {
        case 0: {
          const _ELitInt = e$2;
          const _v = _ELitInt._0;
          return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0DTP410yangyiding15cairn_2dmeasure3src4core5Value4VInt(_v));
        }
        case 1: {
          const _ELitReal = e$2;
          const _v$2 = _ELitReal._0;
          return !_M0FP410yangyiding15cairn_2dmeasure3src4core9d__finite(_v$2) ? new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "domain", _M0FP410yangyiding15cairn_2dmeasure3src4core8span__of(e$2), "结果非有限", "")) : new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0DTP410yangyiding15cairn_2dmeasure3src4core5Value5VReal(_v$2));
        }
        case 2: {
          const _EMeasure = e$2;
          const _center = _EMeasure._0;
          const _sigma = _EMeasure._1;
          const _atoms = _EMeasure._4;
          const _span = _EMeasure._5;
          const __node = _EMeasure._6;
          const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
          _M0MPB13StringBuilder13write__objectGsE(_string_builder, ctx.cell);
          const _p = ":L";
          _string_builder.val = `${_string_builder.val}${_p}`;
          _M0MPB13StringBuilder13write__objectGiE(_string_builder, _span.line);
          const _p$2 = ":n";
          _string_builder.val = `${_string_builder.val}${_p$2}`;
          _M0MPB13StringBuilder13write__objectGiE(_string_builder, __node);
          const base = _string_builder.val;
          let src;
          if (ctx.depth > 0 || ctx.indexes.len > 0) {
            const b = _M0MPB13StringBuilder21StringBuilder_2einner(8);
            b.val = `${b.val}${base}`;
            const _bind = ctx.path;
            const _bind$2 = _bind.len;
            const _bind$3 = _bind.buf;
            let _tmp$2 = 0;
            while (true) {
              const _ = _tmp$2;
              if (_ < _bind$2) {
                const nm = _bind$3[_];
                const _p$3 = ">";
                b.val = `${b.val}${_p$3}`;
                b.val = `${b.val}${nm}`;
                _tmp$2 = _ + 1 | 0;
                continue;
              } else {
                break;
              }
            }
            const _p$3 = "@";
            b.val = `${b.val}${_p$3}`;
            const _p$4 = _M0MPC13int3Int18to__string_2einner(ctx.serial, 10);
            b.val = `${b.val}${_p$4}`;
            src = b.val;
          } else {
            src = base;
          }
          let r;
          if (_sigma.$tag === 1) {
            const _Some = _sigma;
            const _s = _Some._0;
            r = _M0FP410yangyiding15cairn_2dmeasure3src4core13measure__make(_center, _s, _atoms, src);
          } else {
            r = _M0FP410yangyiding15cairn_2dmeasure3src4core20measure__make__plain(_center, _atoms, src);
          }
          if (r.$tag === 1) {
            const _Ok = r;
            const _m = _Ok._0;
            return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0DTP410yangyiding15cairn_2dmeasure3src4core5Value8VMeasure(_m));
          } else {
            const _Err = r;
            const _s = _Err._0;
            return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "dimension", _span, _s, ""));
          }
        }
        case 3: {
          const _EVar = e$2;
          const _name = _EVar._0;
          const _span$2 = _EVar._1;
          const _bind = _M0MPB3Map3getGsRP410yangyiding15cairn_2dmeasure3src4core5ValueE(scope, _name);
          if (_bind === undefined) {
          } else {
            const _Some = _bind;
            const _v$3 = _Some;
            return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(_v$3);
          }
          let i = ctx.indexes.len - 1 | 0;
          while (true) {
            if (i >= 0) {
              const _bind$2 = ctx.indexes;
              const _bind$3 = i;
              if (_bind$3 < 0 || _bind$3 >= _bind$2.len) {
                $panic();
              }
              const pair = _bind$2.buf[_bind$3];
              if (pair._0 === _name) {
                return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0DTP410yangyiding15cairn_2dmeasure3src4core5Value4VInt(pair._1));
              }
              i = i - 1 | 0;
              continue;
            } else {
              break;
            }
          }
          const _bind$2 = _M0MPB3Map3getGsRP410yangyiding15cairn_2dmeasure3src4core5ValueE(ctx.env, _name);
          if (_bind$2 === undefined) {
          } else {
            const _Some = _bind$2;
            const _v$3 = _Some;
            return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(_v$3);
          }
          const _bind$3 = _M0MPB3Map3getGsRP410yangyiding15cairn_2dmeasure3src4core10FormulaDefE(ctx.formulas, _name);
          if (_bind$3 === undefined) {
          } else {
            const _Some = _bind$3;
            const _def = _Some;
            return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0DTP410yangyiding15cairn_2dmeasure3src4core5Value8VFormula(new _M0TP410yangyiding15cairn_2dmeasure3src4core10FormulaSig(_def.name, _def.params, _def.outputs)));
          }
          if (_M0FP410yangyiding15cairn_2dmeasure3src4core13ascii__eq__ci(_name, "pi")) {
            return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0DTP410yangyiding15cairn_2dmeasure3src4core5Value5VReal(3.1415926535897931));
          }
          const _bind$4 = _M0FP410yangyiding15cairn_2dmeasure3src4core14reserved__kind(_name);
          if (_bind$4 === undefined) {
            const _string_builder$2 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
            const _p$3 = "未定义的名称 ";
            _string_builder$2.val = `${_string_builder$2.val}${_p$3}`;
            _M0MPB13StringBuilder13write__objectGsE(_string_builder$2, _name);
            return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "undefined", _span$2, _string_builder$2.val, ""));
          } else {
            const _Some = _bind$4;
            const _kind = _Some;
            const _string_builder$2 = _M0MPB13StringBuilder21StringBuilder_2einner(8);
            _M0MPB13StringBuilder13write__objectGsE(_string_builder$2, _name);
            const _p$3 = " 是保留的";
            _string_builder$2.val = `${_string_builder$2.val}${_p$3}`;
            _M0MPB13StringBuilder13write__objectGsE(_string_builder$2, _kind);
            const _p$4 = "名,不能作为变量使用";
            _string_builder$2.val = `${_string_builder$2.val}${_p$4}`;
            return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "undefined", _span$2, _string_builder$2.val, ""));
          }
        }
        case 5: {
          const _EBinop = e$2;
          const _op = _EBinop._0;
          const _l = _EBinop._1;
          const _r = _EBinop._2;
          const _span$3 = _EBinop._3;
          const _bind$5 = _M0FP410yangyiding15cairn_2dmeasure3src4core10eval__expr(ctx, _l, scope);
          if (_bind$5.$tag === 0) {
            const _Err = _bind$5;
            const _d = _Err._0;
            return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
          } else {
            const _Ok = _bind$5;
            const _lv = _Ok._0;
            const _bind$6 = _M0FP410yangyiding15cairn_2dmeasure3src4core10eval__expr(ctx, _r, scope);
            if (_bind$6.$tag === 0) {
              const _Err = _bind$6;
              const _d = _Err._0;
              return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
            } else {
              const _Ok$2 = _bind$6;
              const _rv = _Ok$2._0;
              return _M0FP410yangyiding15cairn_2dmeasure3src4core11binop__vals(ctx, _op, _lv, _rv, _span$3);
            }
          }
        }
        case 6: {
          const _ENeg = e$2;
          const _x = _ENeg._0;
          const _span$4 = _ENeg._1;
          const _bind$6 = _M0FP410yangyiding15cairn_2dmeasure3src4core10eval__expr(ctx, _x, scope);
          if (_bind$6.$tag === 0) {
            const _Err = _bind$6;
            const _d = _Err._0;
            return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
          } else {
            const _Ok = _bind$6;
            const _v$3 = _Ok._0;
            return _M0FP410yangyiding15cairn_2dmeasure3src4core9neg__vals(ctx, _v$3, _span$4);
          }
        }
        case 9: {
          const _EGroup = e$2;
          const _x$2 = _EGroup._0;
          _tmp = _x$2;
          continue _L;
        }
        case 7: {
          const _ERange = e$2;
          const _span$5 = _ERange._3;
          return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "params", _span$5, "范围只能用于调用实参或 each 的次数", ""));
        }
        case 8: {
          const _EEq = e$2;
          const _span$6 = _EEq._2;
          return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "params", _span$6, "方程(==)只能出现在 solve 的第一参数中", ""));
        }
        default: {
          const _ECall = e$2;
          const _name$2 = _ECall._0;
          const _args = _ECall._1;
          const _span$7 = _ECall._2;
          return _M0FP410yangyiding15cairn_2dmeasure3src4core10eval__call(ctx, _name$2, _args, _span$7, scope);
        }
      }
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core10eval__call(ctx, name, args, span, scope) {
    if (_M0FP410yangyiding15cairn_2dmeasure3src4core13ascii__eq__ci(name, "solve")) {
      return _M0FP410yangyiding15cairn_2dmeasure3src4core11eval__solve(ctx, args, span, scope);
    }
    if (_M0FP410yangyiding15cairn_2dmeasure3src4core13ascii__eq__ci(name, "each")) {
      return _M0FP410yangyiding15cairn_2dmeasure3src4core10eval__each(ctx, args, span, scope);
    }
    if (_M0FP410yangyiding15cairn_2dmeasure3src4core13ascii__eq__ci(name, "sqrt") || (_M0FP410yangyiding15cairn_2dmeasure3src4core13ascii__eq__ci(name, "sin") || _M0FP410yangyiding15cairn_2dmeasure3src4core13ascii__eq__ci(name, "cos"))) {
      return _M0FP410yangyiding15cairn_2dmeasure3src4core14eval__math__fn(ctx, _M0FP410yangyiding15cairn_2dmeasure3src4core16ascii__lower__of(name), args, span, scope);
    }
    if (_M0FP410yangyiding15cairn_2dmeasure3src4core13ascii__eq__ci(name, "pi")) {
      return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "params", span, "pi 是常量,不能作为函数调用", ""));
    }
    const _bind = _M0FP410yangyiding15cairn_2dmeasure3src4core16resolve__formula(ctx, name);
    if (_bind === undefined) {
      const _bind$2 = _M0MPB3Map3getGsRP410yangyiding15cairn_2dmeasure3src4core5ValueE(ctx.env, name);
      if (_bind$2 === undefined) {
        const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        const _p = "未定义的名称 ";
        _string_builder.val = `${_string_builder.val}${_p}`;
        _M0MPB13StringBuilder13write__objectGsE(_string_builder, name);
        return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "undefined", span, _string_builder.val, ""));
      } else {
        const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        _M0MPB13StringBuilder13write__objectGsE(_string_builder, name);
        const _p = " 不是公式,不能调用";
        _string_builder.val = `${_string_builder.val}${_p}`;
        return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "params", span, _string_builder.val, ""));
      }
    } else {
      return _M0FP410yangyiding15cairn_2dmeasure3src4core13call__formula(ctx, name, args, span, scope, false);
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core10eval__each(ctx, args, span, scope) {
    if (args.len !== 3) {
      return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "params", span, "each 需要三个参数:表达式、索引名、次数", "试试 each[i^2, i, 10]"));
    }
    if (1 >= args.len) {
      $panic();
    }
    const idx_expr = _M0FP410yangyiding15cairn_2dmeasure3src4core12strip__group(args.buf[1]);
    let iname;
    if (idx_expr.$tag === 3) {
      const _EVar = idx_expr;
      const _n = _EVar._0;
      const _bind = _M0FP410yangyiding15cairn_2dmeasure3src4core14reserved__kind(_n);
      if (_bind === undefined) {
      } else {
        if (1 >= args.len) {
          $panic();
        }
        const _tmp = _M0FP410yangyiding15cairn_2dmeasure3src4core8span__of(args.buf[1]);
        const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        const _p = "each 的索引名不能是保留名:";
        _string_builder.val = `${_string_builder.val}${_p}`;
        _M0MPB13StringBuilder13write__objectGsE(_string_builder, _n);
        return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "params", _tmp, _string_builder.val, ""));
      }
      iname = _n;
    } else {
      if (1 >= args.len) {
        $panic();
      }
      return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "params", _M0FP410yangyiding15cairn_2dmeasure3src4core8span__of(args.buf[1]), "each 的第二个参数需要是索引名", "试试 each[i^2, i, 10]"));
    }
    if (2 >= args.len) {
      $panic();
    }
    const _bind = _M0FP410yangyiding15cairn_2dmeasure3src4core12strip__group(args.buf[2]);
    let idxs;
    if (_bind.$tag === 7) {
      const _ERange = _bind;
      const _l = _ERange._0;
      const _r = _ERange._1;
      const _s = _ERange._2;
      const _rsp = _ERange._3;
      const _bind$2 = _M0FP410yangyiding15cairn_2dmeasure3src4core13expand__range(ctx, _l, _r, _s, _rsp, scope);
      if (_bind$2.$tag === 0) {
        const _Err = _bind$2;
        const _d = _Err._0;
        return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
      } else {
        const _Ok = _bind$2;
        idxs = _Ok._0;
      }
    } else {
      if (2 >= args.len) {
        $panic();
      }
      const _bind$2 = _M0FP410yangyiding15cairn_2dmeasure3src4core10eval__expr(ctx, args.buf[2], scope);
      if (_bind$2.$tag === 0) {
        const _Err = _bind$2;
        const _d = _Err._0;
        return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
      } else {
        const _Ok = _bind$2;
        const _x = _Ok._0;
        if (_x.$tag === 0) {
          const _VInt = _x;
          const _n = _VInt._0;
          if (BigInt.asIntN(64, _n) < BigInt.asIntN(64, 0n)) {
            if (2 >= args.len) {
              $panic();
            }
            return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "domain", _M0FP410yangyiding15cairn_2dmeasure3src4core8span__of(args.buf[2]), "遍历次数不能为负数", ""));
          }
          if (BigInt.asIntN(64, _n) > BigInt.asIntN(64, 10000n)) {
            if (2 >= args.len) {
              $panic();
            }
            return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "limit", _M0FP410yangyiding15cairn_2dmeasure3src4core8span__of(args.buf[2]), "遍历展开超过 10000 项上限", ""));
          }
          const arr = new _M0TPB5ArrayGlE([], 0);
          let k = 0n;
          while (true) {
            if (BigInt.asIntN(64, k) < BigInt.asIntN(64, _n)) {
              _M0MPC15array5Array4pushGRPB5ArrayGdEE(arr, k);
              k = BigInt.asUintN(64, k + 1n);
              continue;
            } else {
              break;
            }
          }
          idxs = arr;
        } else {
          if (2 >= args.len) {
            $panic();
          }
          return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "domain", _M0FP410yangyiding15cairn_2dmeasure3src4core8span__of(args.buf[2]), "each 的次数必须是整数或范围", ""));
        }
      }
    }
    const values = new _M0TPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core5ValueE([], 0);
    let k = 0;
    let failed = undefined;
    let failed_item = 0;
    const _bind$2 = idxs.len;
    const _bind$3 = idxs.buf;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind$2) {
        const iv = _bind$3[_];
        _M0MPC15array5Array4pushGRPB5ArrayGdEE(ctx.indexes, { _0: iname, _1: iv });
        ctx.serial = ctx.serial + 1 | 0;
        if (0 >= args.len) {
          $panic();
        }
        const r = _M0FP410yangyiding15cairn_2dmeasure3src4core10eval__expr(ctx, args.buf[0], scope);
        _M0MPC15array5Array3popGRP410yangyiding15cairn_2dmeasure3src4core9BIntervalE(ctx.indexes);
        if (r.$tag === 1) {
          const _Ok = r;
          const _v = _Ok._0;
          _M0MPC15array5Array4pushGRPB5ArrayGdEE(values, _v);
        } else {
          const _Err = r;
          const _d = _Err._0;
          failed = _d;
          failed_item = k + 1 | 0;
          break;
        }
        k = k + 1 | 0;
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    const _bind$4 = failed;
    if (_bind$4 === undefined) {
      return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0DTP410yangyiding15cairn_2dmeasure3src4core5Value4VSeq(values));
    } else {
      const _Some = _bind$4;
      const _d = _Some;
      if (idxs.len > 1) {
        let hint;
        if (_d.hint.length > 0) {
          const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
          _M0MPB13StringBuilder13write__objectGsE(_string_builder, _d.hint);
          const _p = ";第 ";
          _string_builder.val = `${_string_builder.val}${_p}`;
          _M0MPB13StringBuilder13write__objectGiE(_string_builder, failed_item);
          const _p$2 = " 项";
          _string_builder.val = `${_string_builder.val}${_p$2}`;
          hint = _string_builder.val;
        } else {
          const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
          const _p = "第 ";
          _string_builder.val = `${_string_builder.val}${_p}`;
          _M0MPB13StringBuilder13write__objectGiE(_string_builder, failed_item);
          const _p$2 = " 项";
          _string_builder.val = `${_string_builder.val}${_p$2}`;
          hint = _string_builder.val;
        }
        return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(new _M0TP410yangyiding15cairn_2dmeasure3src4core10Diagnostic(_d.code, _d.cell, _d.line, _d.col_start, _d.col_end, _d.message, hint));
      } else {
        return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
      }
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core13expand__range(ctx, lo_e, hi_e, st_e, span, scope) {
    const _bind = _M0FP410yangyiding15cairn_2dmeasure3src4core10eval__expr(ctx, lo_e, scope);
    let lo;
    if (_bind.$tag === 0) {
      const _Err = _bind;
      const _d = _Err._0;
      return new _M0DTPB6ResultGRPB5ArrayGlERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
    } else {
      const _Ok = _bind;
      const _x = _Ok._0;
      if (_x.$tag === 0) {
        const _VInt = _x;
        lo = _VInt._0;
      } else {
        return new _M0DTPB6ResultGRPB5ArrayGlERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "domain", _M0FP410yangyiding15cairn_2dmeasure3src4core8span__of(lo_e), "范围边界必须是整数", ""));
      }
    }
    const _bind$2 = _M0FP410yangyiding15cairn_2dmeasure3src4core10eval__expr(ctx, hi_e, scope);
    let hi;
    if (_bind$2.$tag === 0) {
      const _Err = _bind$2;
      const _d = _Err._0;
      return new _M0DTPB6ResultGRPB5ArrayGlERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
    } else {
      const _Ok = _bind$2;
      const _x = _Ok._0;
      if (_x.$tag === 0) {
        const _VInt = _x;
        hi = _VInt._0;
      } else {
        return new _M0DTPB6ResultGRPB5ArrayGlERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "domain", _M0FP410yangyiding15cairn_2dmeasure3src4core8span__of(hi_e), "范围边界必须是整数", ""));
      }
    }
    let step;
    if (st_e === undefined) {
      step = 1n;
    } else {
      const _Some = st_e;
      const _se = _Some;
      const _bind$3 = _M0FP410yangyiding15cairn_2dmeasure3src4core10eval__expr(ctx, _se, scope);
      if (_bind$3.$tag === 0) {
        const _Err = _bind$3;
        const _d = _Err._0;
        return new _M0DTPB6ResultGRPB5ArrayGlERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
      } else {
        const _Ok = _bind$3;
        const _x = _Ok._0;
        if (_x.$tag === 0) {
          const _VInt = _x;
          step = _VInt._0;
        } else {
          return new _M0DTPB6ResultGRPB5ArrayGlERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "domain", _M0FP410yangyiding15cairn_2dmeasure3src4core8span__of(_se), "范围步长必须是整数", ""));
        }
      }
    }
    if (BigInt.asUintN(64, step) === BigInt.asUintN(64, 0n)) {
      let zspan;
      if (st_e === undefined) {
        zspan = span;
      } else {
        const _Some = st_e;
        const _se = _Some;
        zspan = _M0FP410yangyiding15cairn_2dmeasure3src4core8span__of(_se);
      }
      return new _M0DTPB6ResultGRPB5ArrayGlERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "domain", zspan, "步长不能为零", ""));
    }
    if (BigInt.asIntN(64, hi) > BigInt.asIntN(64, lo) && BigInt.asIntN(64, step) < BigInt.asIntN(64, 0n) || BigInt.asIntN(64, hi) < BigInt.asIntN(64, lo) && BigInt.asIntN(64, step) > BigInt.asIntN(64, 0n)) {
      return new _M0DTPB6ResultGRPB5ArrayGlERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0TPB5ArrayGlE([], 0));
    }
    const q = ($f64_convert_i64(BigInt.asIntN(64, hi)) - $f64_convert_i64(BigInt.asIntN(64, lo))) / $f64_convert_i64(BigInt.asIntN(64, step));
    if (q > 10000) {
      return new _M0DTPB6ResultGRPB5ArrayGlERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "limit", span, "范围展开超过 10000 项上限", ""));
    }
    const count = BigInt.asUintN(64, $i64_trunc_f64(q) + 1n);
    const arr = new _M0TPB5ArrayGlE([], 0);
    let k = 0n;
    while (true) {
      if (BigInt.asIntN(64, k) < BigInt.asIntN(64, count)) {
        _M0MPC15array5Array4pushGRPB5ArrayGdEE(arr, BigInt.asUintN(64, lo + BigInt.asUintN(64, k * step)));
        k = BigInt.asUintN(64, k + 1n);
        continue;
      } else {
        break;
      }
    }
    return new _M0DTPB6ResultGRPB5ArrayGlERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(arr);
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core14eval__math__fn(ctx, fname, args, span, scope) {
    if (args.len !== 1) {
      const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
      _M0MPB13StringBuilder13write__objectGsE(_string_builder, fname);
      const _p = " 需要 1 个参数,收到 ";
      _string_builder.val = `${_string_builder.val}${_p}`;
      _M0MPB13StringBuilder13write__objectGiE(_string_builder, args.len);
      const _p$2 = " 个";
      _string_builder.val = `${_string_builder.val}${_p$2}`;
      return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "params", span, _string_builder.val, ""));
    }
    if (0 >= args.len) {
      $panic();
    }
    const a = args.buf[0];
    const _bind = _M0FP410yangyiding15cairn_2dmeasure3src4core12strip__group(a);
    let v;
    if (_bind.$tag === 7) {
      const _ERange = _bind;
      const _l = _ERange._0;
      const _r = _ERange._1;
      const _s = _ERange._2;
      const _rsp = _ERange._3;
      const _bind$2 = _M0FP410yangyiding15cairn_2dmeasure3src4core13expand__range(ctx, _l, _r, _s, _rsp, scope);
      if (_bind$2.$tag === 0) {
        const _Err = _bind$2;
        const _d = _Err._0;
        return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
      } else {
        const _Ok = _bind$2;
        const _idxs = _Ok._0;
        const _p = _M0MPC15array5Array20unsafe__make__uninitGlE(_idxs.len);
        const _p$2 = _idxs.len;
        const _p$3 = _idxs.buf;
        let _tmp = 0;
        while (true) {
          const _p$4 = _tmp;
          if (_p$4 < _p$2) {
            const _p$5 = _p$3[_p$4];
            const _p$6 = new _M0DTP410yangyiding15cairn_2dmeasure3src4core5Value4VInt(_p$5);
            _p.buf[_p$4] = _p$6;
            _tmp = _p$4 + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        v = new _M0DTP410yangyiding15cairn_2dmeasure3src4core5Value4VSeq(_p);
      }
    } else {
      const _bind$2 = _M0FP410yangyiding15cairn_2dmeasure3src4core10eval__expr(ctx, a, scope);
      if (_bind$2.$tag === 0) {
        const _Err = _bind$2;
        const _d = _Err._0;
        return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
      } else {
        const _Ok = _bind$2;
        v = _Ok._0;
      }
    }
    return _M0FP410yangyiding15cairn_2dmeasure3src4core11math__apply(ctx, fname, v, span);
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core11eval__solve(ctx, args, span, scope) {
    if (args.len !== 2) {
      return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "params", span, "solve 需要两个参数:方程与未知量", "试试 solve[t^2==4, t]"));
    }
    if (0 >= args.len) {
      $panic();
    }
    const eq = _M0FP410yangyiding15cairn_2dmeasure3src4core12strip__group(args.buf[0]);
    if (eq.$tag === 8) {
      const _EEq = eq;
      const _l = _EEq._0;
      const _r = _EEq._1;
      if (1 >= args.len) {
        $panic();
      }
      const un = _M0FP410yangyiding15cairn_2dmeasure3src4core12strip__group(args.buf[1]);
      let uname;
      if (un.$tag === 3) {
        const _EVar = un;
        const _n = _EVar._0;
        const _bind = _M0FP410yangyiding15cairn_2dmeasure3src4core14reserved__kind(_n);
        if (_bind === undefined) {
        } else {
          if (1 >= args.len) {
            $panic();
          }
          const _tmp = _M0FP410yangyiding15cairn_2dmeasure3src4core8span__of(args.buf[1]);
          const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
          const _p = "solve 的未知量不能是保留名:";
          _string_builder.val = `${_string_builder.val}${_p}`;
          _M0MPB13StringBuilder13write__objectGsE(_string_builder, _n);
          return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "params", _tmp, _string_builder.val, ""));
        }
        uname = _n;
      } else {
        if (1 >= args.len) {
          $panic();
        }
        return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "params", _M0FP410yangyiding15cairn_2dmeasure3src4core8span__of(args.buf[1]), "solve 的第二参数需要是未知量名", "试试 solve[t^2==4, t]"));
      }
      const _bind = [];
      const pc = new _M0TP410yangyiding15cairn_2dmeasure3src4core5PolyC(ctx, scope, _M0MPB3Map3MapGsRPB5ArrayGdEE(new _M0TPB9ArrayViewGUsRPB5ArrayGdEEE(_bind, 0, 0), undefined), uname);
      const _bind$2 = _M0FP410yangyiding15cairn_2dmeasure3src4core10eval__poly(pc, _l);
      let lp;
      if (_bind$2.$tag === 0) {
        const _Err = _bind$2;
        const _d = _Err._0;
        return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
      } else {
        const _Ok = _bind$2;
        lp = _Ok._0;
      }
      const _bind$3 = _M0FP410yangyiding15cairn_2dmeasure3src4core10eval__poly(pc, _r);
      let rp;
      if (_bind$3.$tag === 0) {
        const _Err = _bind$3;
        const _d = _Err._0;
        return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
      } else {
        const _Ok = _bind$3;
        rp = _Ok._0;
      }
      const coef = _M0FP410yangyiding15cairn_2dmeasure3src4core9poly__sub(lp, rp);
      let coef_bad = false;
      const _bind$4 = coef.len;
      const _bind$5 = coef.buf;
      let _tmp = 0;
      while (true) {
        const _ = _tmp;
        if (_ < _bind$4) {
          const c = _bind$5[_];
          if (!_M0FP410yangyiding15cairn_2dmeasure3src4core9d__finite(c)) {
            coef_bad = true;
          }
          _tmp = _ + 1 | 0;
          continue;
        } else {
          break;
        }
      }
      if (coef_bad) {
        return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "solve", _M0FP410yangyiding15cairn_2dmeasure3src4core8span__of(eq), "多项式系数非有限", ""));
      }
      const c2 = _M0FP410yangyiding15cairn_2dmeasure3src4core10poly__trim(coef);
      const deg = c2.len - 1 | 0;
      if (deg > 5) {
        const _tmp$2 = _M0FP410yangyiding15cairn_2dmeasure3src4core8span__of(eq);
        const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        const _p = "仅支持一至五次多项式,当前为 ";
        _string_builder.val = `${_string_builder.val}${_p}`;
        _M0MPB13StringBuilder13write__objectGiE(_string_builder, deg);
        const _p$2 = " 次";
        _string_builder.val = `${_string_builder.val}${_p$2}`;
        return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "solve", _tmp$2, _string_builder.val, ""));
      }
      const coeffs = c2.len === 0 ? new _M0TPB5ArrayGdE([0], 1) : c2;
      const _bind$6 = _M0FP410yangyiding15cairn_2dmeasure3src4core18solve__real__roots(coeffs);
      switch (_bind$6.$tag) {
        case 0: {
          const _SR = _bind$6;
          const _roots = _SR._0;
          const sorted = _M0FP410yangyiding15cairn_2dmeasure3src4core13sort__doubles(_roots);
          if (sorted.len === 0) {
            return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0DTP410yangyiding15cairn_2dmeasure3src4core5Value4VSeq(new _M0TPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core5ValueE([], 0)));
          } else {
            if (sorted.len === 1) {
              if (0 >= sorted.len) {
                $panic();
              }
              return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0DTP410yangyiding15cairn_2dmeasure3src4core5Value5VReal(sorted.buf[0]));
            } else {
              const items = new _M0TPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core5ValueE([], 0);
              const _bind$7 = sorted.len;
              const _bind$8 = sorted.buf;
              let _tmp$2 = 0;
              while (true) {
                const _ = _tmp$2;
                if (_ < _bind$7) {
                  const r = _bind$8[_];
                  _M0MPC15array5Array4pushGRPB5ArrayGdEE(items, new _M0DTP410yangyiding15cairn_2dmeasure3src4core5Value5VReal(r));
                  _tmp$2 = _ + 1 | 0;
                  continue;
                } else {
                  break;
                }
              }
              return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0DTP410yangyiding15cairn_2dmeasure3src4core5Value4VSeq(items));
            }
          }
        }
        case 1: {
          return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "solve", _M0FP410yangyiding15cairn_2dmeasure3src4core8span__of(eq), "解不唯一", "这是一个恒等式"));
        }
        default: {
          const _SRFail = _bind$6;
          const _msg = _SRFail._0;
          return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "solve", _M0FP410yangyiding15cairn_2dmeasure3src4core8span__of(eq), _msg, ""));
        }
      }
    } else {
      if (0 >= args.len) {
        $panic();
      }
      return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "params", _M0FP410yangyiding15cairn_2dmeasure3src4core8span__of(args.buf[0]), "solve 的第一参数需要是用 == 连接的方程", "试试 solve[t^2==4, t]"));
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core10eval__poly(pc, e) {
    let _tmp = e;
    _L: while (true) {
      const e$2 = _tmp;
      const ctx = pc.ctx;
      switch (e$2.$tag) {
        case 0: {
          const _ELitInt = e$2;
          const _v = _ELitInt._0;
          const _span = _ELitInt._2;
          const d = $f64_convert_i64(BigInt.asIntN(64, _v));
          return !_M0FP410yangyiding15cairn_2dmeasure3src4core9d__finite(d) ? new _M0DTPB6ResultGRPB5ArrayGdERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "solve", _span, "方程中的数值无法精确表示", "")) : new _M0DTPB6ResultGRPB5ArrayGdERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0TPB5ArrayGdE([d], 1));
        }
        case 1: {
          const _ELitReal = e$2;
          const _v$2 = _ELitReal._0;
          const _span$2 = _ELitReal._2;
          return !_M0FP410yangyiding15cairn_2dmeasure3src4core9d__finite(_v$2) ? new _M0DTPB6ResultGRPB5ArrayGdERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "solve", _span$2, "方程中出现非有限数值", "")) : new _M0DTPB6ResultGRPB5ArrayGdERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0TPB5ArrayGdE([_v$2], 1));
        }
        case 2: {
          const _EMeasure = e$2;
          const _span$3 = _EMeasure._5;
          return new _M0DTPB6ResultGRPB5ArrayGdERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "solve", _span$3, "方程中出现测量量,仅支持数值多项式", ""));
        }
        case 3: {
          const _EVar = e$2;
          const _name = _EVar._0;
          const _span$4 = _EVar._1;
          if (_name === pc.unknown) {
            return new _M0DTPB6ResultGRPB5ArrayGdERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0TPB5ArrayGdE([0, 1], 2));
          }
          const _bind = _M0MPB3Map3getGsRPB5ArrayGdEE(pc.pscope, _name);
          if (_bind === undefined) {
          } else {
            const _Some = _bind;
            const _p = _Some;
            return new _M0DTPB6ResultGRPB5ArrayGdERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(_p);
          }
          const _bind$2 = _M0MPB3Map3getGsRP410yangyiding15cairn_2dmeasure3src4core5ValueE(pc.scope, _name);
          let v;
          if (_bind$2 === undefined) {
            v = _M0MPB3Map3getGsRP410yangyiding15cairn_2dmeasure3src4core5ValueE(ctx.env, _name);
          } else {
            const _Some = _bind$2;
            const _v$3 = _Some;
            v = _v$3;
          }
          if (v === undefined) {
            let found = undefined;
            let i = ctx.indexes.len - 1 | 0;
            while (true) {
              if (i >= 0) {
                const _bind$3 = ctx.indexes;
                const _bind$4 = i;
                if (_bind$4 < 0 || _bind$4 >= _bind$3.len) {
                  $panic();
                }
                const pair = _bind$3.buf[_bind$4];
                if (pair._0 === _name) {
                  found = pair._1;
                  i = -1;
                } else {
                  i = i - 1 | 0;
                }
                continue;
              } else {
                break;
              }
            }
            const _bind$3 = found;
            if (_bind$3 === undefined) {
              const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
              const _p = "未定义的名称 ";
              _string_builder.val = `${_string_builder.val}${_p}`;
              _M0MPB13StringBuilder13write__objectGsE(_string_builder, _name);
              return new _M0DTPB6ResultGRPB5ArrayGdERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "undefined", _span$4, _string_builder.val, ""));
            } else {
              const _Some = _bind$3;
              const _i = _Some;
              return new _M0DTPB6ResultGRPB5ArrayGdERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0TPB5ArrayGdE([$f64_convert_i64(BigInt.asIntN(64, _i))], 1));
            }
          } else {
            const _Some = v;
            const _x = _Some;
            switch (_x.$tag) {
              case 0: {
                const _VInt = _x;
                const _i = _VInt._0;
                return new _M0DTPB6ResultGRPB5ArrayGdERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0TPB5ArrayGdE([$f64_convert_i64(BigInt.asIntN(64, _i))], 1));
              }
              case 1: {
                const _VReal = _x;
                const _d = _VReal._0;
                return !_M0FP410yangyiding15cairn_2dmeasure3src4core9d__finite(_d) ? new _M0DTPB6ResultGRPB5ArrayGdERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "solve", _span$4, "方程中出现非有限数值", "")) : new _M0DTPB6ResultGRPB5ArrayGdERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0TPB5ArrayGdE([_d], 1));
              }
              default: {
                const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
                const _p = "方程中出现非数值项:";
                _string_builder.val = `${_string_builder.val}${_p}`;
                _M0MPB13StringBuilder13write__objectGsE(_string_builder, _name);
                return new _M0DTPB6ResultGRPB5ArrayGdERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "solve", _span$4, _string_builder.val, ""));
              }
            }
          }
        }
        case 6: {
          const _ENeg = e$2;
          const _x = _ENeg._0;
          const _bind$3 = _M0FP410yangyiding15cairn_2dmeasure3src4core10eval__poly(pc, _x);
          if (_bind$3.$tag === 0) {
            const _Err = _bind$3;
            const _d = _Err._0;
            return new _M0DTPB6ResultGRPB5ArrayGdERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
          } else {
            const _Ok = _bind$3;
            const _p = _Ok._0;
            return new _M0DTPB6ResultGRPB5ArrayGdERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(_M0FP410yangyiding15cairn_2dmeasure3src4core9poly__neg(_p));
          }
        }
        case 9: {
          const _EGroup = e$2;
          const _x$2 = _EGroup._0;
          _tmp = _x$2;
          continue _L;
        }
        case 5: {
          const _EBinop = e$2;
          const _op = _EBinop._0;
          const _l = _EBinop._1;
          const _r = _EBinop._2;
          const _span$5 = _EBinop._3;
          switch (_op) {
            case "+": {
              const _bind$4 = _M0FP410yangyiding15cairn_2dmeasure3src4core10eval__poly(pc, _l);
              if (_bind$4.$tag === 0) {
                const _Err = _bind$4;
                const _d = _Err._0;
                return new _M0DTPB6ResultGRPB5ArrayGdERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
              } else {
                const _Ok = _bind$4;
                const _lp = _Ok._0;
                const _bind$5 = _M0FP410yangyiding15cairn_2dmeasure3src4core10eval__poly(pc, _r);
                if (_bind$5.$tag === 0) {
                  const _Err = _bind$5;
                  const _d = _Err._0;
                  return new _M0DTPB6ResultGRPB5ArrayGdERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
                } else {
                  const _Ok$2 = _bind$5;
                  const _rp = _Ok$2._0;
                  return new _M0DTPB6ResultGRPB5ArrayGdERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(_M0FP410yangyiding15cairn_2dmeasure3src4core9poly__add(_lp, _rp));
                }
              }
            }
            case "-": {
              const _bind$5 = _M0FP410yangyiding15cairn_2dmeasure3src4core10eval__poly(pc, _l);
              if (_bind$5.$tag === 0) {
                const _Err = _bind$5;
                const _d = _Err._0;
                return new _M0DTPB6ResultGRPB5ArrayGdERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
              } else {
                const _Ok = _bind$5;
                const _lp = _Ok._0;
                const _bind$6 = _M0FP410yangyiding15cairn_2dmeasure3src4core10eval__poly(pc, _r);
                if (_bind$6.$tag === 0) {
                  const _Err = _bind$6;
                  const _d = _Err._0;
                  return new _M0DTPB6ResultGRPB5ArrayGdERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
                } else {
                  const _Ok$2 = _bind$6;
                  const _rp = _Ok$2._0;
                  return new _M0DTPB6ResultGRPB5ArrayGdERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(_M0FP410yangyiding15cairn_2dmeasure3src4core9poly__sub(_lp, _rp));
                }
              }
            }
            case "*": {
              const _bind$6 = _M0FP410yangyiding15cairn_2dmeasure3src4core10eval__poly(pc, _l);
              if (_bind$6.$tag === 0) {
                const _Err = _bind$6;
                const _d = _Err._0;
                return new _M0DTPB6ResultGRPB5ArrayGdERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
              } else {
                const _Ok = _bind$6;
                const _lp = _Ok._0;
                const _bind$7 = _M0FP410yangyiding15cairn_2dmeasure3src4core10eval__poly(pc, _r);
                if (_bind$7.$tag === 0) {
                  const _Err = _bind$7;
                  const _d = _Err._0;
                  return new _M0DTPB6ResultGRPB5ArrayGdERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
                } else {
                  const _Ok$2 = _bind$7;
                  const _rp = _Ok$2._0;
                  const _bind$8 = _M0FP410yangyiding15cairn_2dmeasure3src4core9poly__mul(_lp, _rp);
                  if (_bind$8.$tag === 0) {
                    const _Err = _bind$8;
                    const _s = _Err._0;
                    return new _M0DTPB6ResultGRPB5ArrayGdERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "solve", _span$5, _s, ""));
                  } else {
                    const _Ok$3 = _bind$8;
                    const _p = _Ok$3._0;
                    return new _M0DTPB6ResultGRPB5ArrayGdERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(_p);
                  }
                }
              }
            }
            case "/": {
              return new _M0DTPB6ResultGRPB5ArrayGdERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "solve", _span$5, "仅支持一至五次多项式(不支持除法)", ""));
            }
            case "^": {
              const _bind$7 = _M0FP410yangyiding15cairn_2dmeasure3src4core10eval__poly(pc, _l);
              if (_bind$7.$tag === 0) {
                const _Err = _bind$7;
                const _d = _Err._0;
                return new _M0DTPB6ResultGRPB5ArrayGdERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
              } else {
                const _Ok = _bind$7;
                const _lp = _Ok._0;
                const _bind$8 = _M0FP410yangyiding15cairn_2dmeasure3src4core14poly__exponent(pc, _r);
                if (_bind$8.$tag === 0) {
                  const _Err = _bind$8;
                  const _d = _Err._0;
                  return new _M0DTPB6ResultGRPB5ArrayGdERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
                } else {
                  const _Ok$2 = _bind$8;
                  const _n = _Ok$2._0;
                  const _bind$9 = _M0FP410yangyiding15cairn_2dmeasure3src4core9poly__pow(_lp, _n);
                  if (_bind$9.$tag === 0) {
                    const _Err = _bind$9;
                    const _s = _Err._0;
                    return new _M0DTPB6ResultGRPB5ArrayGdERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "solve", _span$5, _s, ""));
                  } else {
                    const _Ok$3 = _bind$9;
                    const _p = _Ok$3._0;
                    return new _M0DTPB6ResultGRPB5ArrayGdERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(_p);
                  }
                }
              }
            }
            default: {
              const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
              const _p = "未知的运算符 ";
              _string_builder.val = `${_string_builder.val}${_p}`;
              _M0MPB13StringBuilder13write__objectGsE(_string_builder, _op);
              return new _M0DTPB6ResultGRPB5ArrayGdERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "solve", _span$5, _string_builder.val, ""));
            }
          }
        }
        case 8: {
          const _EEq = e$2;
          const _span$6 = _EEq._2;
          return new _M0DTPB6ResultGRPB5ArrayGdERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "solve", _span$6, "方程中不能嵌套方程", ""));
        }
        case 7: {
          const _ERange = e$2;
          const _span$7 = _ERange._3;
          return new _M0DTPB6ResultGRPB5ArrayGdERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "solve", _span$7, "仅支持一至五次多项式(不能使用范围)", ""));
        }
        default: {
          const _ECall = e$2;
          const _name$2 = _ECall._0;
          const _args = _ECall._1;
          const _span$8 = _ECall._2;
          return _M0FP410yangyiding15cairn_2dmeasure3src4core10poly__call(pc, _name$2, _args, _span$8);
        }
      }
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core10poly__call(pc, name, args, span) {
    const ctx = pc.ctx;
    if (_M0FP410yangyiding15cairn_2dmeasure3src4core13ascii__eq__ci(name, "pi")) {
      return new _M0DTPB6ResultGRPB5ArrayGdERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0TPB5ArrayGdE([3.1415926535897931], 1));
    }
    if (_M0FP410yangyiding15cairn_2dmeasure3src4core13ascii__eq__ci(name, "solve") || _M0FP410yangyiding15cairn_2dmeasure3src4core13ascii__eq__ci(name, "each")) {
      const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
      const _p = "仅支持一至五次多项式(方程内不能用 ";
      _string_builder.val = `${_string_builder.val}${_p}`;
      _M0MPB13StringBuilder13write__objectGsE(_string_builder, _M0FP410yangyiding15cairn_2dmeasure3src4core17ascii__lower__of2(name));
      const _p$2 = ")";
      _string_builder.val = `${_string_builder.val}${_p$2}`;
      return new _M0DTPB6ResultGRPB5ArrayGdERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "solve", span, _string_builder.val, ""));
    }
    if (_M0FP410yangyiding15cairn_2dmeasure3src4core13ascii__eq__ci(name, "sqrt") || (_M0FP410yangyiding15cairn_2dmeasure3src4core13ascii__eq__ci(name, "sin") || _M0FP410yangyiding15cairn_2dmeasure3src4core13ascii__eq__ci(name, "cos"))) {
      if (0 >= args.len) {
        $panic();
      }
      if (_M0FP410yangyiding15cairn_2dmeasure3src4core23poly__contains__unknown(args.buf[0], pc.unknown)) {
        const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
        const _p = "仅支持一至五次多项式(";
        _string_builder.val = `${_string_builder.val}${_p}`;
        _M0MPB13StringBuilder13write__objectGsE(_string_builder, _M0FP410yangyiding15cairn_2dmeasure3src4core17ascii__lower__of2(name));
        const _p$2 = " 内含未知量)";
        _string_builder.val = `${_string_builder.val}${_p$2}`;
        return new _M0DTPB6ResultGRPB5ArrayGdERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "solve", span, _string_builder.val, ""));
      }
      const _bind = _M0FP410yangyiding15cairn_2dmeasure3src4core18strip__group__list(args);
      if (0 >= _bind.len) {
        $panic();
      }
      const _bind$2 = _M0FP410yangyiding15cairn_2dmeasure3src4core10eval__expr(ctx, _bind.buf[0], pc.scope);
      if (_bind$2.$tag === 0) {
        const _Err = _bind$2;
        const _d = _Err._0;
        return new _M0DTPB6ResultGRPB5ArrayGdERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
      } else {
        const _Ok = _bind$2;
        const _x = _Ok._0;
        switch (_x.$tag) {
          case 0: {
            const _VInt = _x;
            const _i = _VInt._0;
            return new _M0DTPB6ResultGRPB5ArrayGdERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0TPB5ArrayGdE([$f64_convert_i64(BigInt.asIntN(64, _i))], 1));
          }
          case 1: {
            const _VReal = _x;
            const _d = _VReal._0;
            return !_M0FP410yangyiding15cairn_2dmeasure3src4core9d__finite(_d) ? new _M0DTPB6ResultGRPB5ArrayGdERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "solve", span, "方程中出现非有限数值", "")) : new _M0DTPB6ResultGRPB5ArrayGdERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0TPB5ArrayGdE([_d], 1));
          }
          default: {
            return new _M0DTPB6ResultGRPB5ArrayGdERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "solve", span, "方程中出现非数值项", ""));
          }
        }
      }
    } else {
      const _bind = _M0FP410yangyiding15cairn_2dmeasure3src4core16resolve__formula(ctx, name);
      if (_bind === undefined) {
        const _bind$2 = _M0MPB3Map3getGsRP410yangyiding15cairn_2dmeasure3src4core5ValueE(ctx.env, name);
        if (_bind$2 === undefined) {
          const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
          const _p = "未定义的名称 ";
          _string_builder.val = `${_string_builder.val}${_p}`;
          _M0MPB13StringBuilder13write__objectGsE(_string_builder, name);
          return new _M0DTPB6ResultGRPB5ArrayGdERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "undefined", span, _string_builder.val, ""));
        } else {
          const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
          _M0MPB13StringBuilder13write__objectGsE(_string_builder, name);
          const _p = " 不是公式,不能调用";
          _string_builder.val = `${_string_builder.val}${_p}`;
          return new _M0DTPB6ResultGRPB5ArrayGdERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "solve", span, _string_builder.val, ""));
        }
      } else {
        const _Some = _bind;
        const _def = _Some;
        if (_def.outputs.len > 0) {
          return new _M0DTPB6ResultGRPB5ArrayGdERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "solve", span, "方程中不能使用带回写的公式", ""));
        }
        if (args.len !== _def.params.len) {
          const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
          _M0MPB13StringBuilder13write__objectGsE(_string_builder, name);
          const _p = " 需要 ";
          _string_builder.val = `${_string_builder.val}${_p}`;
          _M0MPB13StringBuilder13write__objectGiE(_string_builder, _def.params.len);
          const _p$2 = " 个参数,收到 ";
          _string_builder.val = `${_string_builder.val}${_p$2}`;
          _M0MPB13StringBuilder13write__objectGiE(_string_builder, args.len);
          const _p$3 = " 个";
          _string_builder.val = `${_string_builder.val}${_p$3}`;
          return new _M0DTPB6ResultGRPB5ArrayGdERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "params", span, _string_builder.val, ""));
        }
        if (_M0MPC15array5Array8containsGsE(ctx.path, name)) {
          const b = _M0MPB13StringBuilder21StringBuilder_2einner(8);
          const _bind$2 = ctx.path;
          const _bind$3 = _bind$2.len;
          const _bind$4 = _bind$2.buf;
          let _tmp = 0;
          while (true) {
            const i = _tmp;
            if (i < _bind$3) {
              const nm = _bind$4[i];
              if (i > 0) {
                const _p = " → ";
                b.val = `${b.val}${_p}`;
              }
              b.val = `${b.val}${nm}`;
              _tmp = i + 1 | 0;
              continue;
            } else {
              break;
            }
          }
          const _p = " → ";
          b.val = `${b.val}${_p}`;
          b.val = `${b.val}${name}`;
          const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
          const _p$2 = "检测到递归调用:";
          _string_builder.val = `${_string_builder.val}${_p$2}`;
          _M0MPB13StringBuilder13write__objectGsE(_string_builder, b.val);
          return new _M0DTPB6ResultGRPB5ArrayGdERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "limit", span, _string_builder.val, ""));
        }
        if (ctx.depth >= 64) {
          return new _M0DTPB6ResultGRPB5ArrayGdERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "limit", span, "公式展开深度超过上限 64", ""));
        }
        const argpolys = new _M0TPB5ArrayGRPB5ArrayGdEE([], 0);
        const _bind$2 = args.len;
        const _bind$3 = args.buf;
        let _tmp = 0;
        while (true) {
          const _ = _tmp;
          if (_ < _bind$2) {
            const a = _bind$3[_];
            const _bind$4 = _M0FP410yangyiding15cairn_2dmeasure3src4core10eval__poly(pc, a);
            if (_bind$4.$tag === 0) {
              const _Err = _bind$4;
              const _d = _Err._0;
              return new _M0DTPB6ResultGRPB5ArrayGdERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
            } else {
              const _Ok = _bind$4;
              const _p = _Ok._0;
              _M0MPC15array5Array4pushGRPB5ArrayGdEE(argpolys, _p);
            }
            _tmp = _ + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        ctx.depth = ctx.depth + 1 | 0;
        _M0MPC15array5Array4pushGRPB5ArrayGdEE(ctx.path, name);
        ctx.serial = ctx.serial + 1 | 0;
        const _bind$4 = [];
        const ps2 = _M0MPB3Map3MapGsRPB5ArrayGdEE(new _M0TPB9ArrayViewGUsRPB5ArrayGdEEE(_bind$4, 0, 0), undefined);
        const _it = _M0MPB3Map5iter2GsRPC14json4JsonE(pc.pscope);
        while (true) {
          const _bind$5 = _M0MPB5Iter24nextGsRPC14json4JsonE(_it);
          if (_bind$5 === undefined) {
            break;
          } else {
            const _Some$2 = _bind$5;
            const _x = _Some$2;
            const _k = _x._0;
            const _v = _x._1;
            _M0MPB3Map3setGsRPB5ArrayGdEE(ps2, _k, _v);
            continue;
          }
        }
        const _bind$5 = _def.params.len;
        let _tmp$2 = 0;
        while (true) {
          const pi = _tmp$2;
          if (pi < _bind$5) {
            const _bind$6 = _def.params;
            if (pi < 0 || pi >= _bind$6.len) {
              $panic();
            }
            const _tmp$3 = _bind$6.buf[pi];
            if (pi < 0 || pi >= argpolys.len) {
              $panic();
            }
            _M0MPB3Map3setGsRPB5ArrayGdEE(ps2, _tmp$3, argpolys.buf[pi]);
            _tmp$2 = pi + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        const pc2 = new _M0TP410yangyiding15cairn_2dmeasure3src4core5PolyC(ctx, pc.scope, ps2, pc.unknown);
        const _bind$6 = _def.body;
        let r;
        switch (_bind$6.$tag) {
          case 2: {
            const _SExpr = _bind$6;
            const _be = _SExpr._0;
            r = _M0FP410yangyiding15cairn_2dmeasure3src4core10eval__poly(pc2, _be);
            break;
          }
          case 0: {
            r = new _M0DTPB6ResultGRPB5ArrayGdERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "solve", span, "方程中不能使用带回写的公式", ""));
            break;
          }
          default: {
            r = new _M0DTPB6ResultGRPB5ArrayGdERP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "solve", span, "方程中出现非法结构", ""));
          }
        }
        ctx.depth = ctx.depth - 1 | 0;
        _M0MPC15array5Array3popGRP410yangyiding15cairn_2dmeasure3src4core9BIntervalE(ctx.path);
        return r;
      }
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core14poly__exponent(pc, e) {
    const ctx = pc.ctx;
    const s = _M0FP410yangyiding15cairn_2dmeasure3src4core12strip__group(e);
    switch (s.$tag) {
      case 0: {
        const _ELitInt = s;
        const _v = _ELitInt._0;
        return BigInt.asIntN(64, _v) < BigInt.asIntN(64, 0n) ? new _M0DTPB6ResultGlRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "solve", _M0FP410yangyiding15cairn_2dmeasure3src4core8span__of(e), "仅支持一至五次多项式(负幂)", "")) : new _M0DTPB6ResultGlRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(_v);
      }
      case 1: {
        const _ELitReal = s;
        const _d = _ELitReal._0;
        return _d === $f64_convert_i64(BigInt.asIntN(64, $i64_trunc_f64(_d))) && _d >= 0 ? new _M0DTPB6ResultGlRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok($i64_trunc_f64(_d)) : new _M0DTPB6ResultGlRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "solve", _M0FP410yangyiding15cairn_2dmeasure3src4core8span__of(e), "仅支持一至五次多项式(指数必须是非负整数)", ""));
      }
      default: {
        if (_M0FP410yangyiding15cairn_2dmeasure3src4core23poly__contains__unknown(s, pc.unknown)) {
          return new _M0DTPB6ResultGlRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "solve", _M0FP410yangyiding15cairn_2dmeasure3src4core8span__of(e), "仅支持一至五次多项式(指数含未知量)", ""));
        } else {
          const _bind = _M0FP410yangyiding15cairn_2dmeasure3src4core10eval__expr(ctx, s, pc.scope);
          if (_bind.$tag === 0) {
            const _Err = _bind;
            const _d$2 = _Err._0;
            return new _M0DTPB6ResultGlRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d$2);
          } else {
            const _Ok = _bind;
            const _x = _Ok._0;
            switch (_x.$tag) {
              case 0: {
                const _VInt = _x;
                const _i = _VInt._0;
                return BigInt.asIntN(64, _i) < BigInt.asIntN(64, 0n) ? new _M0DTPB6ResultGlRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "solve", _M0FP410yangyiding15cairn_2dmeasure3src4core8span__of(e), "仅支持一至五次多项式(负幂)", "")) : new _M0DTPB6ResultGlRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(_i);
              }
              case 1: {
                const _VReal = _x;
                const _d$2 = _VReal._0;
                return _d$2 === $f64_convert_i64(BigInt.asIntN(64, $i64_trunc_f64(_d$2))) && _d$2 >= 0 ? new _M0DTPB6ResultGlRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok($i64_trunc_f64(_d$2)) : new _M0DTPB6ResultGlRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "solve", _M0FP410yangyiding15cairn_2dmeasure3src4core8span__of(e), "幂指数必须是整数", ""));
              }
              default: {
                return new _M0DTPB6ResultGlRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "solve", _M0FP410yangyiding15cairn_2dmeasure3src4core8span__of(e), "幂指数必须是整数", ""));
              }
            }
          }
        }
      }
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core12empty__scope() {
    const _bind = [];
    return _M0MPB3Map3MapGsRP410yangyiding15cairn_2dmeasure3src4core5ValueE(new _M0TPB9ArrayViewGUsRP410yangyiding15cairn_2dmeasure3src4core5ValueEE(_bind, 0, 0), undefined);
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core10exec__stmt(ctx, stmt) {
    switch (stmt.$tag) {
      case 0: {
        const _SAssign = stmt;
        const _name = _SAssign._0;
        const _e = _SAssign._1;
        const _bind = _M0FP410yangyiding15cairn_2dmeasure3src4core10eval__expr(ctx, _e, _M0FP410yangyiding15cairn_2dmeasure3src4core12empty__scope());
        if (_bind.$tag === 0) {
          const _Err = _bind;
          const _d = _Err._0;
          return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_d);
        } else {
          const _Ok = _bind;
          const _v = _Ok._0;
          _M0MPB3Map3setGsRP410yangyiding15cairn_2dmeasure3src4core5ValueE(ctx.env, _name, _v);
          _M0MPB3Map6removeGsRP410yangyiding15cairn_2dmeasure3src4core10FormulaDefE(ctx.formulas, _name);
          return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(_v);
        }
      }
      case 1: {
        const _SDef = stmt;
        const _name$2 = _SDef._0;
        const _params = _SDef._1;
        const _body = _SDef._2;
        const outputs = new _M0TPB5ArrayGsE([], 0);
        switch (_body.$tag) {
          case 0: {
            const _SAssign$2 = _body;
            const _ln = _SAssign$2._0;
            const _lspan = _SAssign$2._2;
            if (!_M0MPC15array5Array8containsGsE(_params, _ln)) {
              const _string_builder = _M0MPB13StringBuilder21StringBuilder_2einner(8);
              const _p = "公式体内只能给形参赋值:";
              _string_builder.val = `${_string_builder.val}${_p}`;
              _M0MPB13StringBuilder13write__objectGsE(_string_builder, _ln);
              const _p$2 = " 不是 ";
              _string_builder.val = `${_string_builder.val}${_p$2}`;
              _M0MPB13StringBuilder13write__objectGsE(_string_builder, _name$2);
              const _p$3 = " 的形参";
              _string_builder.val = `${_string_builder.val}${_p$3}`;
              return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE3Err(_M0FP410yangyiding15cairn_2dmeasure3src4core9ctx__diag(ctx, "params", _lspan, _string_builder.val, ""));
            }
            _M0MPC15array5Array4pushGRPB5ArrayGdEE(outputs, _ln);
            break;
          }
          case 2: {
            break;
          }
        }
        const def = new _M0TP410yangyiding15cairn_2dmeasure3src4core10FormulaDef(_name$2, _params, outputs, _body);
        _M0MPB3Map3setGsRP410yangyiding15cairn_2dmeasure3src4core10FormulaDefE(ctx.formulas, _name$2, def);
        _M0MPB3Map6removeGsRP410yangyiding15cairn_2dmeasure3src4core5ValueE(ctx.env, _name$2);
        return new _M0DTPB6ResultGRP410yangyiding15cairn_2dmeasure3src4core5ValueRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE2Ok(new _M0DTP410yangyiding15cairn_2dmeasure3src4core5Value8VFormula(new _M0TP410yangyiding15cairn_2dmeasure3src4core10FormulaSig(_name$2, _params, outputs)));
      }
      default: {
        const _SExpr = stmt;
        const _e$2 = _SExpr._0;
        const top = _M0FP410yangyiding15cairn_2dmeasure3src4core12strip__group(_e$2);
        if (top.$tag === 4) {
          const _ECall = top;
          const _name$3 = _ECall._0;
          const _args = _ECall._1;
          const _span = _ECall._2;
          const _bind$2 = _M0FP410yangyiding15cairn_2dmeasure3src4core16resolve__formula(ctx, _name$3);
          if (_bind$2 === undefined) {
            return _M0FP410yangyiding15cairn_2dmeasure3src4core10eval__expr(ctx, _e$2, _M0FP410yangyiding15cairn_2dmeasure3src4core12empty__scope());
          } else {
            const _Some = _bind$2;
            const _def = _Some;
            return _def.outputs.len > 0 ? _M0FP410yangyiding15cairn_2dmeasure3src4core13call__formula(ctx, _name$3, _args, _span, _M0FP410yangyiding15cairn_2dmeasure3src4core12empty__scope(), true) : _M0FP410yangyiding15cairn_2dmeasure3src4core10eval__expr(ctx, _e$2, _M0FP410yangyiding15cairn_2dmeasure3src4core12empty__scope());
          }
        } else {
          return _M0FP410yangyiding15cairn_2dmeasure3src4core10eval__expr(ctx, _e$2, _M0FP410yangyiding15cairn_2dmeasure3src4core12empty__scope());
        }
      }
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core10run__cells(cells) {
    const _bind = [];
    const env = _M0MPB3Map3MapGsRP410yangyiding15cairn_2dmeasure3src4core5ValueE(new _M0TPB9ArrayViewGUsRP410yangyiding15cairn_2dmeasure3src4core5ValueEE(_bind, 0, 0), undefined);
    const _bind$2 = [];
    const formulas = _M0MPB3Map3MapGsRP410yangyiding15cairn_2dmeasure3src4core10FormulaDefE(new _M0TPB9ArrayViewGUsRP410yangyiding15cairn_2dmeasure3src4core10FormulaDefEE(_bind$2, 0, 0), undefined);
    const results = new _M0TPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core10CellResultE([], 0);
    const errors = new _M0TPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE([], 0);
    const _bind$3 = cells.len;
    const _bind$4 = cells.buf;
    let _tmp = 0;
    while (true) {
      const _ = _tmp;
      if (_ < _bind$3) {
        const cell = _bind$4[_];
        _L: {
          const _bind$5 = _M0FP410yangyiding15cairn_2dmeasure3src4core19parse__cell__source(cell.id, cell.source);
          if (_bind$5.$tag === 0) {
            const _Err = _bind$5;
            const _d = _Err._0;
            _M0MPC15array5Array4pushGRPB5ArrayGdEE(errors, _d);
            break;
          } else {
            const _Ok = _bind$5;
            const _x = _Ok._0;
            if (_x === undefined) {
              break _L;
            } else {
              const _Some = _x;
              const _stmt = _Some;
              const ctx = new _M0TP410yangyiding15cairn_2dmeasure3src4core3Ctx(env, formulas, cell.id, 0, new _M0TPB5ArrayGUslEE([], 0), 0, new _M0TPB5ArrayGsE([], 0));
              const _bind$6 = _M0FP410yangyiding15cairn_2dmeasure3src4core10exec__stmt(ctx, _stmt);
              if (_bind$6.$tag === 1) {
                const _Ok$2 = _bind$6;
                const _v = _Ok$2._0;
                _M0MPC15array5Array4pushGRPB5ArrayGdEE(results, new _M0TP410yangyiding15cairn_2dmeasure3src4core10CellResult(cell.id, _v));
              } else {
                const _Err = _bind$6;
                const _d = _Err._0;
                _M0MPC15array5Array4pushGRPB5ArrayGdEE(errors, _d);
                break;
              }
            }
          }
          break _L;
        }
        _tmp = _ + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    return new _M0TP410yangyiding15cairn_2dmeasure3src4core10RunOutcome(results, errors);
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core22run__failure__response(results, errors) {
    const _tmp = { _0: "ok", _1: _M0FP410yangyiding15cairn_2dmeasure3src4core5jbool(false) };
    const _tmp$2 = { _0: "results", _1: new _M0DTPC14json4Json5Array(results) };
    const _p = _M0MPC15array5Array20unsafe__make__uninitGlE(errors.len);
    const _p$2 = errors.len;
    const _p$3 = errors.buf;
    let _tmp$3 = 0;
    while (true) {
      const _p$4 = _tmp$3;
      if (_p$4 < _p$2) {
        const _p$5 = _p$3[_p$4];
        const _p$6 = _M0FP410yangyiding15cairn_2dmeasure3src4core14diag__to__json(_p$5);
        _p.buf[_p$4] = _p$6;
        _tmp$3 = _p$4 + 1 | 0;
        continue;
      } else {
        break;
      }
    }
    const _p$4 = _p;
    return _M0MPC14json4Json17stringify_2einner(_M0FP410yangyiding15cairn_2dmeasure3src4core4jobj(new _M0TPB5ArrayGUsRPC14json4JsonEE([_tmp, _tmp$2, { _0: "errors", _1: new _M0DTPC14json4Json5Array(_p$4) }], 3)), false, 0, undefined);
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core11handle__run(req) {
    const _bind = _M0FP410yangyiding15cairn_2dmeasure3src4core15language__error(req, true);
    if (_bind === undefined) {
      const _bind$2 = _M0FP410yangyiding15cairn_2dmeasure3src4core12parse__cells(req);
      if (_bind$2.$tag === 0) {
        const _Err = _bind$2;
        const _msg = _Err._0;
        return _M0FP410yangyiding15cairn_2dmeasure3src4core22run__failure__response(new _M0TPB5ArrayGRPC14json4JsonE([], 0), new _M0TPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE([_M0FP410yangyiding15cairn_2dmeasure3src4core10file__diag(_msg, "请求示例:{\"op\":\"run\",\"language\":\"0.1\",\"cells\":[{\"id\":\"a\",\"source\":\"x = 2\"}]}")], 1));
      } else {
        const _Ok = _bind$2;
        const _cells = _Ok._0;
        const outcome = _M0FP410yangyiding15cairn_2dmeasure3src4core10run__cells(_cells);
        const _p = outcome.results;
        const _p$2 = _M0MPC15array5Array20unsafe__make__uninitGlE(_p.len);
        const _p$3 = _p.len;
        const _p$4 = _p.buf;
        let _tmp = 0;
        while (true) {
          const _p$5 = _tmp;
          if (_p$5 < _p$3) {
            const _p$6 = _p$4[_p$5];
            const _p$7 = _M0FP410yangyiding15cairn_2dmeasure3src4core22cell__result__to__json(_p$6);
            _p$2.buf[_p$5] = _p$7;
            _tmp = _p$5 + 1 | 0;
            continue;
          } else {
            break;
          }
        }
        const results = _p$2;
        return outcome.errors.len === 0 ? _M0MPC14json4Json17stringify_2einner(_M0FP410yangyiding15cairn_2dmeasure3src4core4jobj(new _M0TPB5ArrayGUsRPC14json4JsonEE([{ _0: "ok", _1: _M0FP410yangyiding15cairn_2dmeasure3src4core5jbool(true) }, { _0: "results", _1: new _M0DTPC14json4Json5Array(results) }], 2)), false, 0, undefined) : _M0FP410yangyiding15cairn_2dmeasure3src4core22run__failure__response(results, outcome.errors);
      }
    } else {
      const _Some = _bind;
      const _d = _Some;
      return _M0FP410yangyiding15cairn_2dmeasure3src4core22run__failure__response(new _M0TPB5ArrayGRPC14json4JsonE([], 0), new _M0TPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE([_d], 1));
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core8dispatch(req) {
    const _bind = _M0MPB3Map3getGsRPC14json4JsonE(req, "op");
    if (_bind === undefined) {
      return _M0FP410yangyiding15cairn_2dmeasure3src4core22errors__only__response(new _M0TPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE([_M0FP410yangyiding15cairn_2dmeasure3src4core10file__diag("请求缺少字段 op", "示例:{\"op\":\"run\",\"language\":\"0.1\",\"cells\":[]}")], 1));
    } else {
      const _Some = _bind;
      const _x = _Some;
      if (_x.$tag === 4) {
        const _String = _x;
        const _op = _String._0;
        return _op === "run" ? _M0FP410yangyiding15cairn_2dmeasure3src4core11handle__run(req) : _op === "latex" ? _M0FP410yangyiding15cairn_2dmeasure3src4core13handle__latex(req) : _op === "convert" ? _M0FP410yangyiding15cairn_2dmeasure3src4core15handle__convert(req) : _M0FP410yangyiding15cairn_2dmeasure3src4core22errors__only__response(new _M0TPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE([_M0FP410yangyiding15cairn_2dmeasure3src4core10file__diag(`不支持的 op:${_op}`, "支持 run、latex、convert")], 1));
      } else {
        return _M0FP410yangyiding15cairn_2dmeasure3src4core22errors__only__response(new _M0TPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE([_M0FP410yangyiding15cairn_2dmeasure3src4core10file__diag("字段 op 必须是字符串", "示例:\"op\":\"run\"")], 1));
      }
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src4core15handle__request(request_json) {
    let parsed;
    let _try_err;
    _L: {
      _L$2: {
        const _bind = _M0FPC14json13parse_2einner(new _M0TPC16string10StringView(request_json, 0, request_json.length), 128, false, false);
        let _tmp;
        if (_bind.$tag === 1) {
          const _ok = _bind;
          _tmp = _ok._0;
        } else {
          const _err = _bind;
          _try_err = _err._0;
          break _L$2;
        }
        parsed = new _M0DTPB6ResultGRPC14json4JsonRPC14json10ParseErrorE2Ok(_tmp);
        break _L;
      }
      parsed = new _M0DTPB6ResultGRPC14json4JsonRPC14json10ParseErrorE3Err(_try_err);
    }
    if (parsed.$tag === 1) {
      const _Ok = parsed;
      const _x = _Ok._0;
      if (_x.$tag === 6) {
        const _Object = _x;
        const _req = _Object._0;
        return _M0FP410yangyiding15cairn_2dmeasure3src4core8dispatch(_req);
      } else {
        return _M0FP410yangyiding15cairn_2dmeasure3src4core22errors__only__response(new _M0TPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE([_M0FP410yangyiding15cairn_2dmeasure3src4core10file__diag("请求必须是 JSON 对象", "示例:{\"op\":\"run\",\"language\":\"0.1\",\"cells\":[]}")], 1));
      }
    } else {
      return _M0FP410yangyiding15cairn_2dmeasure3src4core22errors__only__response(new _M0TPB5ArrayGRP410yangyiding15cairn_2dmeasure3src4core10DiagnosticE([_M0FP410yangyiding15cairn_2dmeasure3src4core10file__diag("请求不是有效的 JSON", "请检查引号、逗号与括号是否配对;输入必须是 UTF-8 文本")], 1));
    }
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src6kernel11cm__version() {
    return "0.1.0";
  }
  function _M0FP410yangyiding15cairn_2dmeasure3src6kernel19cm__handle__request(request_json) {
    return _M0FP410yangyiding15cairn_2dmeasure3src4core15handle__request(request_json);
  }
  globalThis.cm_version = _M0FP410yangyiding15cairn_2dmeasure3src6kernel11cm__version;
  globalThis.cm_handle_request = _M0FP410yangyiding15cairn_2dmeasure3src6kernel19cm__handle__request;
})();

// ---- Cairn Measure browser adapter (generated by scripts/build-kernel.mjs) ----
;(function () {
  if (typeof globalThis.cm_handle_request !== "function") return;
  var api = {
    version: function () { return globalThis.cm_version(); },
    runCells: function (req) { return globalThis.cm_handle_request(req); },
    latexCells: function (req) { return globalThis.cm_handle_request(req); },
    convertMeasure: function (req) { return globalThis.cm_handle_request(req); }
  };
  globalThis.CairnMeasure = api;
  if (typeof window !== "undefined") window.CairnMeasure = api;
})();
