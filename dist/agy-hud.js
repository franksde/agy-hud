#!/usr/bin/env node
"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// node_modules/ansi-regex/index.js
var require_ansi_regex = __commonJS({
  "node_modules/ansi-regex/index.js"(exports2, module2) {
    "use strict";
    module2.exports = ({ onlyFirst = false } = {}) => {
      const pattern = [
        "[\\u001B\\u009B][[\\]()#;?]*(?:(?:(?:(?:;[-a-zA-Z\\d\\/#&.:=?%@~_]+)*|[a-zA-Z\\d]+(?:;[-a-zA-Z\\d\\/#&.:=?%@~_]*)*)?\\u0007)",
        "(?:(?:\\d{1,4}(?:;\\d{0,4})*)?[\\dA-PR-TZcf-ntqry=><~]))"
      ].join("|");
      return new RegExp(pattern, onlyFirst ? void 0 : "g");
    };
  }
});

// node_modules/strip-ansi/index.js
var require_strip_ansi = __commonJS({
  "node_modules/strip-ansi/index.js"(exports2, module2) {
    "use strict";
    var ansiRegex = require_ansi_regex();
    module2.exports = (string) => typeof string === "string" ? string.replace(ansiRegex(), "") : string;
  }
});

// node_modules/is-fullwidth-code-point/index.js
var require_is_fullwidth_code_point = __commonJS({
  "node_modules/is-fullwidth-code-point/index.js"(exports2, module2) {
    "use strict";
    var isFullwidthCodePoint = (codePoint) => {
      if (Number.isNaN(codePoint)) {
        return false;
      }
      if (codePoint >= 4352 && (codePoint <= 4447 || // Hangul Jamo
      codePoint === 9001 || // LEFT-POINTING ANGLE BRACKET
      codePoint === 9002 || // RIGHT-POINTING ANGLE BRACKET
      // CJK Radicals Supplement .. Enclosed CJK Letters and Months
      11904 <= codePoint && codePoint <= 12871 && codePoint !== 12351 || // Enclosed CJK Letters and Months .. CJK Unified Ideographs Extension A
      12880 <= codePoint && codePoint <= 19903 || // CJK Unified Ideographs .. Yi Radicals
      19968 <= codePoint && codePoint <= 42182 || // Hangul Jamo Extended-A
      43360 <= codePoint && codePoint <= 43388 || // Hangul Syllables
      44032 <= codePoint && codePoint <= 55203 || // CJK Compatibility Ideographs
      63744 <= codePoint && codePoint <= 64255 || // Vertical Forms
      65040 <= codePoint && codePoint <= 65049 || // CJK Compatibility Forms .. Small Form Variants
      65072 <= codePoint && codePoint <= 65131 || // Halfwidth and Fullwidth Forms
      65281 <= codePoint && codePoint <= 65376 || 65504 <= codePoint && codePoint <= 65510 || // Kana Supplement
      110592 <= codePoint && codePoint <= 110593 || // Enclosed Ideographic Supplement
      127488 <= codePoint && codePoint <= 127569 || // CJK Unified Ideographs Extension B .. Tertiary Ideographic Plane
      131072 <= codePoint && codePoint <= 262141)) {
        return true;
      }
      return false;
    };
    module2.exports = isFullwidthCodePoint;
    module2.exports.default = isFullwidthCodePoint;
  }
});

// node_modules/string-width/node_modules/emoji-regex/index.js
var require_emoji_regex = __commonJS({
  "node_modules/string-width/node_modules/emoji-regex/index.js"(exports2, module2) {
    "use strict";
    module2.exports = function() {
      return /\uD83C\uDFF4\uDB40\uDC67\uDB40\uDC62(?:\uDB40\uDC65\uDB40\uDC6E\uDB40\uDC67|\uDB40\uDC73\uDB40\uDC63\uDB40\uDC74|\uDB40\uDC77\uDB40\uDC6C\uDB40\uDC73)\uDB40\uDC7F|\uD83D\uDC68(?:\uD83C\uDFFC\u200D(?:\uD83E\uDD1D\u200D\uD83D\uDC68\uD83C\uDFFB|\uD83C[\uDF3E\uDF73\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uD83E[\uDDAF-\uDDB3\uDDBC\uDDBD])|\uD83C\uDFFF\u200D(?:\uD83E\uDD1D\u200D\uD83D\uDC68(?:\uD83C[\uDFFB-\uDFFE])|\uD83C[\uDF3E\uDF73\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uD83E[\uDDAF-\uDDB3\uDDBC\uDDBD])|\uD83C\uDFFE\u200D(?:\uD83E\uDD1D\u200D\uD83D\uDC68(?:\uD83C[\uDFFB-\uDFFD])|\uD83C[\uDF3E\uDF73\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uD83E[\uDDAF-\uDDB3\uDDBC\uDDBD])|\uD83C\uDFFD\u200D(?:\uD83E\uDD1D\u200D\uD83D\uDC68(?:\uD83C[\uDFFB\uDFFC])|\uD83C[\uDF3E\uDF73\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uD83E[\uDDAF-\uDDB3\uDDBC\uDDBD])|\u200D(?:\u2764\uFE0F\u200D(?:\uD83D\uDC8B\u200D)?\uD83D\uDC68|(?:\uD83D[\uDC68\uDC69])\u200D(?:\uD83D\uDC66\u200D\uD83D\uDC66|\uD83D\uDC67\u200D(?:\uD83D[\uDC66\uDC67]))|\uD83D\uDC66\u200D\uD83D\uDC66|\uD83D\uDC67\u200D(?:\uD83D[\uDC66\uDC67])|(?:\uD83D[\uDC68\uDC69])\u200D(?:\uD83D[\uDC66\uDC67])|[\u2695\u2696\u2708]\uFE0F|\uD83D[\uDC66\uDC67]|\uD83C[\uDF3E\uDF73\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uD83E[\uDDAF-\uDDB3\uDDBC\uDDBD])|(?:\uD83C\uDFFB\u200D[\u2695\u2696\u2708]|\uD83C\uDFFF\u200D[\u2695\u2696\u2708]|\uD83C\uDFFE\u200D[\u2695\u2696\u2708]|\uD83C\uDFFD\u200D[\u2695\u2696\u2708]|\uD83C\uDFFC\u200D[\u2695\u2696\u2708])\uFE0F|\uD83C\uDFFB\u200D(?:\uD83C[\uDF3E\uDF73\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uD83E[\uDDAF-\uDDB3\uDDBC\uDDBD])|\uD83C[\uDFFB-\uDFFF])|(?:\uD83E\uDDD1\uD83C\uDFFB\u200D\uD83E\uDD1D\u200D\uD83E\uDDD1|\uD83D\uDC69\uD83C\uDFFC\u200D\uD83E\uDD1D\u200D\uD83D\uDC69)\uD83C\uDFFB|\uD83E\uDDD1(?:\uD83C\uDFFF\u200D\uD83E\uDD1D\u200D\uD83E\uDDD1(?:\uD83C[\uDFFB-\uDFFF])|\u200D\uD83E\uDD1D\u200D\uD83E\uDDD1)|(?:\uD83E\uDDD1\uD83C\uDFFE\u200D\uD83E\uDD1D\u200D\uD83E\uDDD1|\uD83D\uDC69\uD83C\uDFFF\u200D\uD83E\uDD1D\u200D(?:\uD83D[\uDC68\uDC69]))(?:\uD83C[\uDFFB-\uDFFE])|(?:\uD83E\uDDD1\uD83C\uDFFC\u200D\uD83E\uDD1D\u200D\uD83E\uDDD1|\uD83D\uDC69\uD83C\uDFFD\u200D\uD83E\uDD1D\u200D\uD83D\uDC69)(?:\uD83C[\uDFFB\uDFFC])|\uD83D\uDC69(?:\uD83C\uDFFE\u200D(?:\uD83E\uDD1D\u200D\uD83D\uDC68(?:\uD83C[\uDFFB-\uDFFD\uDFFF])|\uD83C[\uDF3E\uDF73\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uD83E[\uDDAF-\uDDB3\uDDBC\uDDBD])|\uD83C\uDFFC\u200D(?:\uD83E\uDD1D\u200D\uD83D\uDC68(?:\uD83C[\uDFFB\uDFFD-\uDFFF])|\uD83C[\uDF3E\uDF73\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uD83E[\uDDAF-\uDDB3\uDDBC\uDDBD])|\uD83C\uDFFB\u200D(?:\uD83E\uDD1D\u200D\uD83D\uDC68(?:\uD83C[\uDFFC-\uDFFF])|\uD83C[\uDF3E\uDF73\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uD83E[\uDDAF-\uDDB3\uDDBC\uDDBD])|\uD83C\uDFFD\u200D(?:\uD83E\uDD1D\u200D\uD83D\uDC68(?:\uD83C[\uDFFB\uDFFC\uDFFE\uDFFF])|\uD83C[\uDF3E\uDF73\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uD83E[\uDDAF-\uDDB3\uDDBC\uDDBD])|\u200D(?:\u2764\uFE0F\u200D(?:\uD83D\uDC8B\u200D(?:\uD83D[\uDC68\uDC69])|\uD83D[\uDC68\uDC69])|\uD83C[\uDF3E\uDF73\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uD83E[\uDDAF-\uDDB3\uDDBC\uDDBD])|\uD83C\uDFFF\u200D(?:\uD83C[\uDF3E\uDF73\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uD83E[\uDDAF-\uDDB3\uDDBC\uDDBD]))|\uD83D\uDC69\u200D\uD83D\uDC69\u200D(?:\uD83D\uDC66\u200D\uD83D\uDC66|\uD83D\uDC67\u200D(?:\uD83D[\uDC66\uDC67]))|(?:\uD83E\uDDD1\uD83C\uDFFD\u200D\uD83E\uDD1D\u200D\uD83E\uDDD1|\uD83D\uDC69\uD83C\uDFFE\u200D\uD83E\uDD1D\u200D\uD83D\uDC69)(?:\uD83C[\uDFFB-\uDFFD])|\uD83D\uDC69\u200D\uD83D\uDC66\u200D\uD83D\uDC66|\uD83D\uDC69\u200D\uD83D\uDC69\u200D(?:\uD83D[\uDC66\uDC67])|(?:\uD83D\uDC41\uFE0F\u200D\uD83D\uDDE8|\uD83D\uDC69(?:\uD83C\uDFFF\u200D[\u2695\u2696\u2708]|\uD83C\uDFFE\u200D[\u2695\u2696\u2708]|\uD83C\uDFFC\u200D[\u2695\u2696\u2708]|\uD83C\uDFFB\u200D[\u2695\u2696\u2708]|\uD83C\uDFFD\u200D[\u2695\u2696\u2708]|\u200D[\u2695\u2696\u2708])|(?:(?:\u26F9|\uD83C[\uDFCB\uDFCC]|\uD83D\uDD75)\uFE0F|\uD83D\uDC6F|\uD83E[\uDD3C\uDDDE\uDDDF])\u200D[\u2640\u2642]|(?:\u26F9|\uD83C[\uDFCB\uDFCC]|\uD83D\uDD75)(?:\uD83C[\uDFFB-\uDFFF])\u200D[\u2640\u2642]|(?:\uD83C[\uDFC3\uDFC4\uDFCA]|\uD83D[\uDC6E\uDC71\uDC73\uDC77\uDC81\uDC82\uDC86\uDC87\uDE45-\uDE47\uDE4B\uDE4D\uDE4E\uDEA3\uDEB4-\uDEB6]|\uD83E[\uDD26\uDD37-\uDD39\uDD3D\uDD3E\uDDB8\uDDB9\uDDCD-\uDDCF\uDDD6-\uDDDD])(?:(?:\uD83C[\uDFFB-\uDFFF])\u200D[\u2640\u2642]|\u200D[\u2640\u2642])|\uD83C\uDFF4\u200D\u2620)\uFE0F|\uD83D\uDC69\u200D\uD83D\uDC67\u200D(?:\uD83D[\uDC66\uDC67])|\uD83C\uDFF3\uFE0F\u200D\uD83C\uDF08|\uD83D\uDC15\u200D\uD83E\uDDBA|\uD83D\uDC69\u200D\uD83D\uDC66|\uD83D\uDC69\u200D\uD83D\uDC67|\uD83C\uDDFD\uD83C\uDDF0|\uD83C\uDDF4\uD83C\uDDF2|\uD83C\uDDF6\uD83C\uDDE6|[#\*0-9]\uFE0F\u20E3|\uD83C\uDDE7(?:\uD83C[\uDDE6\uDDE7\uDDE9-\uDDEF\uDDF1-\uDDF4\uDDF6-\uDDF9\uDDFB\uDDFC\uDDFE\uDDFF])|\uD83C\uDDF9(?:\uD83C[\uDDE6\uDDE8\uDDE9\uDDEB-\uDDED\uDDEF-\uDDF4\uDDF7\uDDF9\uDDFB\uDDFC\uDDFF])|\uD83C\uDDEA(?:\uD83C[\uDDE6\uDDE8\uDDEA\uDDEC\uDDED\uDDF7-\uDDFA])|\uD83E\uDDD1(?:\uD83C[\uDFFB-\uDFFF])|\uD83C\uDDF7(?:\uD83C[\uDDEA\uDDF4\uDDF8\uDDFA\uDDFC])|\uD83D\uDC69(?:\uD83C[\uDFFB-\uDFFF])|\uD83C\uDDF2(?:\uD83C[\uDDE6\uDDE8-\uDDED\uDDF0-\uDDFF])|\uD83C\uDDE6(?:\uD83C[\uDDE8-\uDDEC\uDDEE\uDDF1\uDDF2\uDDF4\uDDF6-\uDDFA\uDDFC\uDDFD\uDDFF])|\uD83C\uDDF0(?:\uD83C[\uDDEA\uDDEC-\uDDEE\uDDF2\uDDF3\uDDF5\uDDF7\uDDFC\uDDFE\uDDFF])|\uD83C\uDDED(?:\uD83C[\uDDF0\uDDF2\uDDF3\uDDF7\uDDF9\uDDFA])|\uD83C\uDDE9(?:\uD83C[\uDDEA\uDDEC\uDDEF\uDDF0\uDDF2\uDDF4\uDDFF])|\uD83C\uDDFE(?:\uD83C[\uDDEA\uDDF9])|\uD83C\uDDEC(?:\uD83C[\uDDE6\uDDE7\uDDE9-\uDDEE\uDDF1-\uDDF3\uDDF5-\uDDFA\uDDFC\uDDFE])|\uD83C\uDDF8(?:\uD83C[\uDDE6-\uDDEA\uDDEC-\uDDF4\uDDF7-\uDDF9\uDDFB\uDDFD-\uDDFF])|\uD83C\uDDEB(?:\uD83C[\uDDEE-\uDDF0\uDDF2\uDDF4\uDDF7])|\uD83C\uDDF5(?:\uD83C[\uDDE6\uDDEA-\uDDED\uDDF0-\uDDF3\uDDF7-\uDDF9\uDDFC\uDDFE])|\uD83C\uDDFB(?:\uD83C[\uDDE6\uDDE8\uDDEA\uDDEC\uDDEE\uDDF3\uDDFA])|\uD83C\uDDF3(?:\uD83C[\uDDE6\uDDE8\uDDEA-\uDDEC\uDDEE\uDDF1\uDDF4\uDDF5\uDDF7\uDDFA\uDDFF])|\uD83C\uDDE8(?:\uD83C[\uDDE6\uDDE8\uDDE9\uDDEB-\uDDEE\uDDF0-\uDDF5\uDDF7\uDDFA-\uDDFF])|\uD83C\uDDF1(?:\uD83C[\uDDE6-\uDDE8\uDDEE\uDDF0\uDDF7-\uDDFB\uDDFE])|\uD83C\uDDFF(?:\uD83C[\uDDE6\uDDF2\uDDFC])|\uD83C\uDDFC(?:\uD83C[\uDDEB\uDDF8])|\uD83C\uDDFA(?:\uD83C[\uDDE6\uDDEC\uDDF2\uDDF3\uDDF8\uDDFE\uDDFF])|\uD83C\uDDEE(?:\uD83C[\uDDE8-\uDDEA\uDDF1-\uDDF4\uDDF6-\uDDF9])|\uD83C\uDDEF(?:\uD83C[\uDDEA\uDDF2\uDDF4\uDDF5])|(?:\uD83C[\uDFC3\uDFC4\uDFCA]|\uD83D[\uDC6E\uDC71\uDC73\uDC77\uDC81\uDC82\uDC86\uDC87\uDE45-\uDE47\uDE4B\uDE4D\uDE4E\uDEA3\uDEB4-\uDEB6]|\uD83E[\uDD26\uDD37-\uDD39\uDD3D\uDD3E\uDDB8\uDDB9\uDDCD-\uDDCF\uDDD6-\uDDDD])(?:\uD83C[\uDFFB-\uDFFF])|(?:\u26F9|\uD83C[\uDFCB\uDFCC]|\uD83D\uDD75)(?:\uD83C[\uDFFB-\uDFFF])|(?:[\u261D\u270A-\u270D]|\uD83C[\uDF85\uDFC2\uDFC7]|\uD83D[\uDC42\uDC43\uDC46-\uDC50\uDC66\uDC67\uDC6B-\uDC6D\uDC70\uDC72\uDC74-\uDC76\uDC78\uDC7C\uDC83\uDC85\uDCAA\uDD74\uDD7A\uDD90\uDD95\uDD96\uDE4C\uDE4F\uDEC0\uDECC]|\uD83E[\uDD0F\uDD18-\uDD1C\uDD1E\uDD1F\uDD30-\uDD36\uDDB5\uDDB6\uDDBB\uDDD2-\uDDD5])(?:\uD83C[\uDFFB-\uDFFF])|(?:[\u231A\u231B\u23E9-\u23EC\u23F0\u23F3\u25FD\u25FE\u2614\u2615\u2648-\u2653\u267F\u2693\u26A1\u26AA\u26AB\u26BD\u26BE\u26C4\u26C5\u26CE\u26D4\u26EA\u26F2\u26F3\u26F5\u26FA\u26FD\u2705\u270A\u270B\u2728\u274C\u274E\u2753-\u2755\u2757\u2795-\u2797\u27B0\u27BF\u2B1B\u2B1C\u2B50\u2B55]|\uD83C[\uDC04\uDCCF\uDD8E\uDD91-\uDD9A\uDDE6-\uDDFF\uDE01\uDE1A\uDE2F\uDE32-\uDE36\uDE38-\uDE3A\uDE50\uDE51\uDF00-\uDF20\uDF2D-\uDF35\uDF37-\uDF7C\uDF7E-\uDF93\uDFA0-\uDFCA\uDFCF-\uDFD3\uDFE0-\uDFF0\uDFF4\uDFF8-\uDFFF]|\uD83D[\uDC00-\uDC3E\uDC40\uDC42-\uDCFC\uDCFF-\uDD3D\uDD4B-\uDD4E\uDD50-\uDD67\uDD7A\uDD95\uDD96\uDDA4\uDDFB-\uDE4F\uDE80-\uDEC5\uDECC\uDED0-\uDED2\uDED5\uDEEB\uDEEC\uDEF4-\uDEFA\uDFE0-\uDFEB]|\uD83E[\uDD0D-\uDD3A\uDD3C-\uDD45\uDD47-\uDD71\uDD73-\uDD76\uDD7A-\uDDA2\uDDA5-\uDDAA\uDDAE-\uDDCA\uDDCD-\uDDFF\uDE70-\uDE73\uDE78-\uDE7A\uDE80-\uDE82\uDE90-\uDE95])|(?:[#\*0-9\xA9\xAE\u203C\u2049\u2122\u2139\u2194-\u2199\u21A9\u21AA\u231A\u231B\u2328\u23CF\u23E9-\u23F3\u23F8-\u23FA\u24C2\u25AA\u25AB\u25B6\u25C0\u25FB-\u25FE\u2600-\u2604\u260E\u2611\u2614\u2615\u2618\u261D\u2620\u2622\u2623\u2626\u262A\u262E\u262F\u2638-\u263A\u2640\u2642\u2648-\u2653\u265F\u2660\u2663\u2665\u2666\u2668\u267B\u267E\u267F\u2692-\u2697\u2699\u269B\u269C\u26A0\u26A1\u26AA\u26AB\u26B0\u26B1\u26BD\u26BE\u26C4\u26C5\u26C8\u26CE\u26CF\u26D1\u26D3\u26D4\u26E9\u26EA\u26F0-\u26F5\u26F7-\u26FA\u26FD\u2702\u2705\u2708-\u270D\u270F\u2712\u2714\u2716\u271D\u2721\u2728\u2733\u2734\u2744\u2747\u274C\u274E\u2753-\u2755\u2757\u2763\u2764\u2795-\u2797\u27A1\u27B0\u27BF\u2934\u2935\u2B05-\u2B07\u2B1B\u2B1C\u2B50\u2B55\u3030\u303D\u3297\u3299]|\uD83C[\uDC04\uDCCF\uDD70\uDD71\uDD7E\uDD7F\uDD8E\uDD91-\uDD9A\uDDE6-\uDDFF\uDE01\uDE02\uDE1A\uDE2F\uDE32-\uDE3A\uDE50\uDE51\uDF00-\uDF21\uDF24-\uDF93\uDF96\uDF97\uDF99-\uDF9B\uDF9E-\uDFF0\uDFF3-\uDFF5\uDFF7-\uDFFF]|\uD83D[\uDC00-\uDCFD\uDCFF-\uDD3D\uDD49-\uDD4E\uDD50-\uDD67\uDD6F\uDD70\uDD73-\uDD7A\uDD87\uDD8A-\uDD8D\uDD90\uDD95\uDD96\uDDA4\uDDA5\uDDA8\uDDB1\uDDB2\uDDBC\uDDC2-\uDDC4\uDDD1-\uDDD3\uDDDC-\uDDDE\uDDE1\uDDE3\uDDE8\uDDEF\uDDF3\uDDFA-\uDE4F\uDE80-\uDEC5\uDECB-\uDED2\uDED5\uDEE0-\uDEE5\uDEE9\uDEEB\uDEEC\uDEF0\uDEF3-\uDEFA\uDFE0-\uDFEB]|\uD83E[\uDD0D-\uDD3A\uDD3C-\uDD45\uDD47-\uDD71\uDD73-\uDD76\uDD7A-\uDDA2\uDDA5-\uDDAA\uDDAE-\uDDCA\uDDCD-\uDDFF\uDE70-\uDE73\uDE78-\uDE7A\uDE80-\uDE82\uDE90-\uDE95])\uFE0F|(?:[\u261D\u26F9\u270A-\u270D]|\uD83C[\uDF85\uDFC2-\uDFC4\uDFC7\uDFCA-\uDFCC]|\uD83D[\uDC42\uDC43\uDC46-\uDC50\uDC66-\uDC78\uDC7C\uDC81-\uDC83\uDC85-\uDC87\uDC8F\uDC91\uDCAA\uDD74\uDD75\uDD7A\uDD90\uDD95\uDD96\uDE45-\uDE47\uDE4B-\uDE4F\uDEA3\uDEB4-\uDEB6\uDEC0\uDECC]|\uD83E[\uDD0F\uDD18-\uDD1F\uDD26\uDD30-\uDD39\uDD3C-\uDD3E\uDDB5\uDDB6\uDDB8\uDDB9\uDDBB\uDDCD-\uDDCF\uDDD1-\uDDDD])/g;
    };
  }
});

// node_modules/string-width/index.js
var require_string_width = __commonJS({
  "node_modules/string-width/index.js"(exports2, module2) {
    "use strict";
    var stripAnsi2 = require_strip_ansi();
    var isFullwidthCodePoint = require_is_fullwidth_code_point();
    var emojiRegex2 = require_emoji_regex();
    var stringWidth2 = (string) => {
      if (typeof string !== "string" || string.length === 0) {
        return 0;
      }
      string = stripAnsi2(string);
      if (string.length === 0) {
        return 0;
      }
      string = string.replace(emojiRegex2(), "  ");
      let width = 0;
      for (let i = 0; i < string.length; i++) {
        const code = string.codePointAt(i);
        if (code <= 31 || code >= 127 && code <= 159) {
          continue;
        }
        if (code >= 768 && code <= 879) {
          continue;
        }
        if (code > 65535) {
          i++;
        }
        width += isFullwidthCodePoint(code) ? 2 : 1;
      }
      return width;
    };
    module2.exports = stringWidth2;
    module2.exports.default = stringWidth2;
  }
});

// node_modules/emoji-regex/index.js
var require_emoji_regex2 = __commonJS({
  "node_modules/emoji-regex/index.js"(exports2, module2) {
    module2.exports = () => {
      return /[#*0-9]\uFE0F?\u20E3|[\xA9\xAE\u203C\u2049\u2122\u2139\u2194-\u2199\u21A9\u21AA\u231A\u231B\u2328\u23CF\u23ED-\u23EF\u23F1\u23F2\u23F8-\u23FA\u24C2\u25AA\u25AB\u25B6\u25C0\u25FB\u25FC\u25FE\u2600-\u2604\u260E\u2611\u2614\u2615\u2618\u2620\u2622\u2623\u2626\u262A\u262E\u262F\u2638-\u263A\u2640\u2642\u2648-\u2653\u265F\u2660\u2663\u2665\u2666\u2668\u267B\u267E\u267F\u2692\u2694-\u2697\u2699\u269B\u269C\u26A0\u26A7\u26AA\u26B0\u26B1\u26BD\u26BE\u26C4\u26C8\u26CF\u26D1\u26E9\u26F0-\u26F5\u26F7\u26F8\u26FA\u2702\u2708\u2709\u270F\u2712\u2714\u2716\u271D\u2721\u2733\u2734\u2744\u2747\u2757\u2763\u27A1\u2934\u2935\u2B05-\u2B07\u2B1B\u2B1C\u2B55\u3030\u303D\u3297\u3299]\uFE0F?|[\u261D\u270C\u270D](?:\uD83C[\uDFFB-\uDFFF]|\uFE0F)?|[\u270A\u270B](?:\uD83C[\uDFFB-\uDFFF])?|[\u23E9-\u23EC\u23F0\u23F3\u25FD\u2693\u26A1\u26AB\u26C5\u26CE\u26D4\u26EA\u26FD\u2705\u2728\u274C\u274E\u2753-\u2755\u2795-\u2797\u27B0\u27BF\u2B50]|\u26D3\uFE0F?(?:\u200D\uD83D\uDCA5)?|\u26F9(?:\uD83C[\uDFFB-\uDFFF]|\uFE0F)?(?:\u200D[\u2640\u2642]\uFE0F?)?|\u2764\uFE0F?(?:\u200D(?:\uD83D\uDD25|\uD83E\uDE79))?|\uD83C(?:[\uDC04\uDD70\uDD71\uDD7E\uDD7F\uDE02\uDE37\uDF21\uDF24-\uDF2C\uDF36\uDF7D\uDF96\uDF97\uDF99-\uDF9B\uDF9E\uDF9F\uDFCD\uDFCE\uDFD4-\uDFDF\uDFF5\uDFF7]\uFE0F?|[\uDF85\uDFC2\uDFC7](?:\uD83C[\uDFFB-\uDFFF])?|[\uDFC4\uDFCA](?:\uD83C[\uDFFB-\uDFFF])?(?:\u200D[\u2640\u2642]\uFE0F?)?|[\uDFCB\uDFCC](?:\uD83C[\uDFFB-\uDFFF]|\uFE0F)?(?:\u200D[\u2640\u2642]\uFE0F?)?|[\uDCCF\uDD8E\uDD91-\uDD9A\uDE01\uDE1A\uDE2F\uDE32-\uDE36\uDE38-\uDE3A\uDE50\uDE51\uDF00-\uDF20\uDF2D-\uDF35\uDF37-\uDF43\uDF45-\uDF4A\uDF4C-\uDF7C\uDF7E-\uDF84\uDF86-\uDF93\uDFA0-\uDFC1\uDFC5\uDFC6\uDFC8\uDFC9\uDFCF-\uDFD3\uDFE0-\uDFF0\uDFF8-\uDFFF]|\uDDE6\uD83C[\uDDE8-\uDDEC\uDDEE\uDDF1\uDDF2\uDDF4\uDDF6-\uDDFA\uDDFC\uDDFD\uDDFF]|\uDDE7\uD83C[\uDDE6\uDDE7\uDDE9-\uDDEF\uDDF1-\uDDF4\uDDF6-\uDDF9\uDDFB\uDDFC\uDDFE\uDDFF]|\uDDE8\uD83C[\uDDE6\uDDE8\uDDE9\uDDEB-\uDDEE\uDDF0-\uDDF7\uDDFA-\uDDFF]|\uDDE9\uD83C[\uDDEA\uDDEC\uDDEF\uDDF0\uDDF2\uDDF4\uDDFF]|\uDDEA\uD83C[\uDDE6\uDDE8\uDDEA\uDDEC\uDDED\uDDF7-\uDDFA]|\uDDEB\uD83C[\uDDEE-\uDDF0\uDDF2\uDDF4\uDDF7]|\uDDEC\uD83C[\uDDE6\uDDE7\uDDE9-\uDDEE\uDDF1-\uDDF3\uDDF5-\uDDFA\uDDFC\uDDFE]|\uDDED\uD83C[\uDDF0\uDDF2\uDDF3\uDDF7\uDDF9\uDDFA]|\uDDEE\uD83C[\uDDE8-\uDDEA\uDDF1-\uDDF4\uDDF6-\uDDF9]|\uDDEF\uD83C[\uDDEA\uDDF2\uDDF4\uDDF5]|\uDDF0\uD83C[\uDDEA\uDDEC-\uDDEE\uDDF2\uDDF3\uDDF5\uDDF7\uDDFC\uDDFE\uDDFF]|\uDDF1\uD83C[\uDDE6-\uDDE8\uDDEE\uDDF0\uDDF7-\uDDFB\uDDFE]|\uDDF2\uD83C[\uDDE6\uDDE8-\uDDED\uDDF0-\uDDFF]|\uDDF3\uD83C[\uDDE6\uDDE8\uDDEA-\uDDEC\uDDEE\uDDF1\uDDF4\uDDF5\uDDF7\uDDFA\uDDFF]|\uDDF4\uD83C\uDDF2|\uDDF5\uD83C[\uDDE6\uDDEA-\uDDED\uDDF0-\uDDF3\uDDF7-\uDDF9\uDDFC\uDDFE]|\uDDF6\uD83C\uDDE6|\uDDF7\uD83C[\uDDEA\uDDF4\uDDF8\uDDFA\uDDFC]|\uDDF8\uD83C[\uDDE6-\uDDEA\uDDEC-\uDDF4\uDDF7-\uDDF9\uDDFB\uDDFD-\uDDFF]|\uDDF9\uD83C[\uDDE6\uDDE8\uDDE9\uDDEB-\uDDED\uDDEF-\uDDF4\uDDF7\uDDF9\uDDFB\uDDFC\uDDFF]|\uDDFA\uD83C[\uDDE6\uDDEC\uDDF2\uDDF3\uDDF8\uDDFE\uDDFF]|\uDDFB\uD83C[\uDDE6\uDDE8\uDDEA\uDDEC\uDDEE\uDDF3\uDDFA]|\uDDFC\uD83C[\uDDEB\uDDF8]|\uDDFD\uD83C\uDDF0|\uDDFE\uD83C[\uDDEA\uDDF9]|\uDDFF\uD83C[\uDDE6\uDDF2\uDDFC]|\uDF44(?:\u200D\uD83D\uDFEB)?|\uDF4B(?:\u200D\uD83D\uDFE9)?|\uDFC3(?:\uD83C[\uDFFB-\uDFFF])?(?:\u200D(?:[\u2640\u2642]\uFE0F?(?:\u200D\u27A1\uFE0F?)?|\u27A1\uFE0F?))?|\uDFF3\uFE0F?(?:\u200D(?:\u26A7\uFE0F?|\uD83C\uDF08))?|\uDFF4(?:\u200D\u2620\uFE0F?|\uDB40\uDC67\uDB40\uDC62\uDB40(?:\uDC65\uDB40\uDC6E\uDB40\uDC67|\uDC73\uDB40\uDC63\uDB40\uDC74|\uDC77\uDB40\uDC6C\uDB40\uDC73)\uDB40\uDC7F)?)|\uD83D(?:[\uDC3F\uDCFD\uDD49\uDD4A\uDD6F\uDD70\uDD73\uDD76-\uDD79\uDD87\uDD8A-\uDD8D\uDDA5\uDDA8\uDDB1\uDDB2\uDDBC\uDDC2-\uDDC4\uDDD1-\uDDD3\uDDDC-\uDDDE\uDDE1\uDDE3\uDDE8\uDDEF\uDDF3\uDDFA\uDECB\uDECD-\uDECF\uDEE0-\uDEE5\uDEE9\uDEF0\uDEF3]\uFE0F?|[\uDC42\uDC43\uDC46-\uDC50\uDC66\uDC67\uDC6B-\uDC6D\uDC72\uDC74-\uDC76\uDC78\uDC7C\uDC83\uDC85\uDC8F\uDC91\uDCAA\uDD7A\uDD95\uDD96\uDE4C\uDE4F\uDEC0\uDECC](?:\uD83C[\uDFFB-\uDFFF])?|[\uDC6E-\uDC71\uDC73\uDC77\uDC81\uDC82\uDC86\uDC87\uDE45-\uDE47\uDE4B\uDE4D\uDE4E\uDEA3\uDEB4\uDEB5](?:\uD83C[\uDFFB-\uDFFF])?(?:\u200D[\u2640\u2642]\uFE0F?)?|[\uDD74\uDD90](?:\uD83C[\uDFFB-\uDFFF]|\uFE0F)?|[\uDC00-\uDC07\uDC09-\uDC14\uDC16-\uDC25\uDC27-\uDC3A\uDC3C-\uDC3E\uDC40\uDC44\uDC45\uDC51-\uDC65\uDC6A\uDC79-\uDC7B\uDC7D-\uDC80\uDC84\uDC88-\uDC8E\uDC90\uDC92-\uDCA9\uDCAB-\uDCFC\uDCFF-\uDD3D\uDD4B-\uDD4E\uDD50-\uDD67\uDDA4\uDDFB-\uDE2D\uDE2F-\uDE34\uDE37-\uDE41\uDE43\uDE44\uDE48-\uDE4A\uDE80-\uDEA2\uDEA4-\uDEB3\uDEB7-\uDEBF\uDEC1-\uDEC5\uDED0-\uDED2\uDED5-\uDED8\uDEDC-\uDEDF\uDEEB\uDEEC\uDEF4-\uDEFC\uDFE0-\uDFEB\uDFF0]|\uDC08(?:\u200D\u2B1B)?|\uDC15(?:\u200D\uD83E\uDDBA)?|\uDC26(?:\u200D(?:\u2B1B|\uD83D\uDD25))?|\uDC3B(?:\u200D\u2744\uFE0F?)?|\uDC41\uFE0F?(?:\u200D\uD83D\uDDE8\uFE0F?)?|\uDC68(?:\u200D(?:[\u2695\u2696\u2708]\uFE0F?|\u2764\uFE0F?\u200D\uD83D(?:\uDC8B\u200D\uD83D)?\uDC68|\uD83C[\uDF3E\uDF73\uDF7C\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D(?:[\uDC68\uDC69]\u200D\uD83D(?:\uDC66(?:\u200D\uD83D\uDC66)?|\uDC67(?:\u200D\uD83D[\uDC66\uDC67])?)|[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uDC66(?:\u200D\uD83D\uDC66)?|\uDC67(?:\u200D\uD83D[\uDC66\uDC67])?)|\uD83E(?:[\uDDAF\uDDBC\uDDBD](?:\u200D\u27A1\uFE0F?)?|[\uDDB0-\uDDB3]))|\uD83C(?:\uDFFB(?:\u200D(?:[\u2695\u2696\u2708]\uFE0F?|\u2764\uFE0F?\u200D\uD83D(?:\uDC8B\u200D\uD83D)?\uDC68\uD83C[\uDFFB-\uDFFF]|\uD83C[\uDF3E\uDF73\uDF7C\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D(?:[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uDC30\u200D\uD83D\uDC68\uD83C[\uDFFC-\uDFFF])|\uD83E(?:[\uDD1D\uDEEF]\u200D\uD83D\uDC68\uD83C[\uDFFC-\uDFFF]|[\uDDAF\uDDBC\uDDBD](?:\u200D\u27A1\uFE0F?)?|[\uDDB0-\uDDB3])))?|\uDFFC(?:\u200D(?:[\u2695\u2696\u2708]\uFE0F?|\u2764\uFE0F?\u200D\uD83D(?:\uDC8B\u200D\uD83D)?\uDC68\uD83C[\uDFFB-\uDFFF]|\uD83C[\uDF3E\uDF73\uDF7C\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D(?:[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uDC30\u200D\uD83D\uDC68\uD83C[\uDFFB\uDFFD-\uDFFF])|\uD83E(?:[\uDD1D\uDEEF]\u200D\uD83D\uDC68\uD83C[\uDFFB\uDFFD-\uDFFF]|[\uDDAF\uDDBC\uDDBD](?:\u200D\u27A1\uFE0F?)?|[\uDDB0-\uDDB3])))?|\uDFFD(?:\u200D(?:[\u2695\u2696\u2708]\uFE0F?|\u2764\uFE0F?\u200D\uD83D(?:\uDC8B\u200D\uD83D)?\uDC68\uD83C[\uDFFB-\uDFFF]|\uD83C[\uDF3E\uDF73\uDF7C\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D(?:[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uDC30\u200D\uD83D\uDC68\uD83C[\uDFFB\uDFFC\uDFFE\uDFFF])|\uD83E(?:[\uDD1D\uDEEF]\u200D\uD83D\uDC68\uD83C[\uDFFB\uDFFC\uDFFE\uDFFF]|[\uDDAF\uDDBC\uDDBD](?:\u200D\u27A1\uFE0F?)?|[\uDDB0-\uDDB3])))?|\uDFFE(?:\u200D(?:[\u2695\u2696\u2708]\uFE0F?|\u2764\uFE0F?\u200D\uD83D(?:\uDC8B\u200D\uD83D)?\uDC68\uD83C[\uDFFB-\uDFFF]|\uD83C[\uDF3E\uDF73\uDF7C\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D(?:[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uDC30\u200D\uD83D\uDC68\uD83C[\uDFFB-\uDFFD\uDFFF])|\uD83E(?:[\uDD1D\uDEEF]\u200D\uD83D\uDC68\uD83C[\uDFFB-\uDFFD\uDFFF]|[\uDDAF\uDDBC\uDDBD](?:\u200D\u27A1\uFE0F?)?|[\uDDB0-\uDDB3])))?|\uDFFF(?:\u200D(?:[\u2695\u2696\u2708]\uFE0F?|\u2764\uFE0F?\u200D\uD83D(?:\uDC8B\u200D\uD83D)?\uDC68\uD83C[\uDFFB-\uDFFF]|\uD83C[\uDF3E\uDF73\uDF7C\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D(?:[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uDC30\u200D\uD83D\uDC68\uD83C[\uDFFB-\uDFFE])|\uD83E(?:[\uDD1D\uDEEF]\u200D\uD83D\uDC68\uD83C[\uDFFB-\uDFFE]|[\uDDAF\uDDBC\uDDBD](?:\u200D\u27A1\uFE0F?)?|[\uDDB0-\uDDB3])))?))?|\uDC69(?:\u200D(?:[\u2695\u2696\u2708]\uFE0F?|\u2764\uFE0F?\u200D\uD83D(?:\uDC8B\u200D\uD83D)?[\uDC68\uDC69]|\uD83C[\uDF3E\uDF73\uDF7C\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D(?:[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uDC66(?:\u200D\uD83D\uDC66)?|\uDC67(?:\u200D\uD83D[\uDC66\uDC67])?|\uDC69\u200D\uD83D(?:\uDC66(?:\u200D\uD83D\uDC66)?|\uDC67(?:\u200D\uD83D[\uDC66\uDC67])?))|\uD83E(?:[\uDDAF\uDDBC\uDDBD](?:\u200D\u27A1\uFE0F?)?|[\uDDB0-\uDDB3]))|\uD83C(?:\uDFFB(?:\u200D(?:[\u2695\u2696\u2708]\uFE0F?|\u2764\uFE0F?\u200D\uD83D(?:[\uDC68\uDC69]|\uDC8B\u200D\uD83D[\uDC68\uDC69])\uD83C[\uDFFB-\uDFFF]|\uD83C[\uDF3E\uDF73\uDF7C\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D(?:[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uDC30\u200D\uD83D\uDC69\uD83C[\uDFFC-\uDFFF])|\uD83E(?:[\uDDAF\uDDBC\uDDBD](?:\u200D\u27A1\uFE0F?)?|[\uDDB0-\uDDB3]|\uDD1D\u200D\uD83D[\uDC68\uDC69]\uD83C[\uDFFC-\uDFFF]|\uDEEF\u200D\uD83D\uDC69\uD83C[\uDFFC-\uDFFF])))?|\uDFFC(?:\u200D(?:[\u2695\u2696\u2708]\uFE0F?|\u2764\uFE0F?\u200D\uD83D(?:[\uDC68\uDC69]|\uDC8B\u200D\uD83D[\uDC68\uDC69])\uD83C[\uDFFB-\uDFFF]|\uD83C[\uDF3E\uDF73\uDF7C\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D(?:[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uDC30\u200D\uD83D\uDC69\uD83C[\uDFFB\uDFFD-\uDFFF])|\uD83E(?:[\uDDAF\uDDBC\uDDBD](?:\u200D\u27A1\uFE0F?)?|[\uDDB0-\uDDB3]|\uDD1D\u200D\uD83D[\uDC68\uDC69]\uD83C[\uDFFB\uDFFD-\uDFFF]|\uDEEF\u200D\uD83D\uDC69\uD83C[\uDFFB\uDFFD-\uDFFF])))?|\uDFFD(?:\u200D(?:[\u2695\u2696\u2708]\uFE0F?|\u2764\uFE0F?\u200D\uD83D(?:[\uDC68\uDC69]|\uDC8B\u200D\uD83D[\uDC68\uDC69])\uD83C[\uDFFB-\uDFFF]|\uD83C[\uDF3E\uDF73\uDF7C\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D(?:[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uDC30\u200D\uD83D\uDC69\uD83C[\uDFFB\uDFFC\uDFFE\uDFFF])|\uD83E(?:[\uDDAF\uDDBC\uDDBD](?:\u200D\u27A1\uFE0F?)?|[\uDDB0-\uDDB3]|\uDD1D\u200D\uD83D[\uDC68\uDC69]\uD83C[\uDFFB\uDFFC\uDFFE\uDFFF]|\uDEEF\u200D\uD83D\uDC69\uD83C[\uDFFB\uDFFC\uDFFE\uDFFF])))?|\uDFFE(?:\u200D(?:[\u2695\u2696\u2708]\uFE0F?|\u2764\uFE0F?\u200D\uD83D(?:[\uDC68\uDC69]|\uDC8B\u200D\uD83D[\uDC68\uDC69])\uD83C[\uDFFB-\uDFFF]|\uD83C[\uDF3E\uDF73\uDF7C\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D(?:[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uDC30\u200D\uD83D\uDC69\uD83C[\uDFFB-\uDFFD\uDFFF])|\uD83E(?:[\uDDAF\uDDBC\uDDBD](?:\u200D\u27A1\uFE0F?)?|[\uDDB0-\uDDB3]|\uDD1D\u200D\uD83D[\uDC68\uDC69]\uD83C[\uDFFB-\uDFFD\uDFFF]|\uDEEF\u200D\uD83D\uDC69\uD83C[\uDFFB-\uDFFD\uDFFF])))?|\uDFFF(?:\u200D(?:[\u2695\u2696\u2708]\uFE0F?|\u2764\uFE0F?\u200D\uD83D(?:[\uDC68\uDC69]|\uDC8B\u200D\uD83D[\uDC68\uDC69])\uD83C[\uDFFB-\uDFFF]|\uD83C[\uDF3E\uDF73\uDF7C\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D(?:[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uDC30\u200D\uD83D\uDC69\uD83C[\uDFFB-\uDFFE])|\uD83E(?:[\uDDAF\uDDBC\uDDBD](?:\u200D\u27A1\uFE0F?)?|[\uDDB0-\uDDB3]|\uDD1D\u200D\uD83D[\uDC68\uDC69]\uD83C[\uDFFB-\uDFFE]|\uDEEF\u200D\uD83D\uDC69\uD83C[\uDFFB-\uDFFE])))?))?|\uDD75(?:\uD83C[\uDFFB-\uDFFF]|\uFE0F)?(?:\u200D[\u2640\u2642]\uFE0F?)?|\uDE2E(?:\u200D\uD83D\uDCA8)?|\uDE35(?:\u200D\uD83D\uDCAB)?|\uDE36(?:\u200D\uD83C\uDF2B\uFE0F?)?|\uDE42(?:\u200D[\u2194\u2195]\uFE0F?)?|\uDEB6(?:\uD83C[\uDFFB-\uDFFF])?(?:\u200D(?:[\u2640\u2642]\uFE0F?(?:\u200D\u27A1\uFE0F?)?|\u27A1\uFE0F?))?)|\uD83E(?:[\uDD0C\uDD0F\uDD18-\uDD1F\uDD30-\uDD34\uDD36\uDD77\uDDB5\uDDB6\uDDBB\uDDD2\uDDD3\uDDD5\uDEC3-\uDEC5\uDEF0\uDEF2-\uDEF8](?:\uD83C[\uDFFB-\uDFFF])?|[\uDD26\uDD35\uDD37-\uDD39\uDD3C-\uDD3E\uDDB8\uDDB9\uDDCD\uDDCF\uDDD4\uDDD6-\uDDDD](?:\uD83C[\uDFFB-\uDFFF])?(?:\u200D[\u2640\u2642]\uFE0F?)?|[\uDDDE\uDDDF](?:\u200D[\u2640\u2642]\uFE0F?)?|[\uDD0D\uDD0E\uDD10-\uDD17\uDD20-\uDD25\uDD27-\uDD2F\uDD3A\uDD3F-\uDD45\uDD47-\uDD76\uDD78-\uDDB4\uDDB7\uDDBA\uDDBC-\uDDCC\uDDD0\uDDE0-\uDDFF\uDE70-\uDE7C\uDE80-\uDE8A\uDE8E-\uDEC2\uDEC6\uDEC8\uDECD-\uDEDC\uDEDF-\uDEEA\uDEEF]|\uDDCE(?:\uD83C[\uDFFB-\uDFFF])?(?:\u200D(?:[\u2640\u2642]\uFE0F?(?:\u200D\u27A1\uFE0F?)?|\u27A1\uFE0F?))?|\uDDD1(?:\u200D(?:[\u2695\u2696\u2708]\uFE0F?|\uD83C[\uDF3E\uDF73\uDF7C\uDF84\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uD83E(?:[\uDDAF\uDDBC\uDDBD](?:\u200D\u27A1\uFE0F?)?|[\uDDB0-\uDDB3\uDE70]|\uDD1D\u200D\uD83E\uDDD1|\uDDD1\u200D\uD83E\uDDD2(?:\u200D\uD83E\uDDD2)?|\uDDD2(?:\u200D\uD83E\uDDD2)?))|\uD83C(?:\uDFFB(?:\u200D(?:[\u2695\u2696\u2708]\uFE0F?|\u2764\uFE0F?\u200D(?:\uD83D\uDC8B\u200D)?\uD83E\uDDD1\uD83C[\uDFFC-\uDFFF]|\uD83C[\uDF3E\uDF73\uDF7C\uDF84\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D(?:[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uDC30\u200D\uD83E\uDDD1\uD83C[\uDFFC-\uDFFF])|\uD83E(?:[\uDDAF\uDDBC\uDDBD](?:\u200D\u27A1\uFE0F?)?|[\uDDB0-\uDDB3\uDE70]|\uDD1D\u200D\uD83E\uDDD1\uD83C[\uDFFB-\uDFFF]|\uDEEF\u200D\uD83E\uDDD1\uD83C[\uDFFC-\uDFFF])))?|\uDFFC(?:\u200D(?:[\u2695\u2696\u2708]\uFE0F?|\u2764\uFE0F?\u200D(?:\uD83D\uDC8B\u200D)?\uD83E\uDDD1\uD83C[\uDFFB\uDFFD-\uDFFF]|\uD83C[\uDF3E\uDF73\uDF7C\uDF84\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D(?:[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uDC30\u200D\uD83E\uDDD1\uD83C[\uDFFB\uDFFD-\uDFFF])|\uD83E(?:[\uDDAF\uDDBC\uDDBD](?:\u200D\u27A1\uFE0F?)?|[\uDDB0-\uDDB3\uDE70]|\uDD1D\u200D\uD83E\uDDD1\uD83C[\uDFFB-\uDFFF]|\uDEEF\u200D\uD83E\uDDD1\uD83C[\uDFFB\uDFFD-\uDFFF])))?|\uDFFD(?:\u200D(?:[\u2695\u2696\u2708]\uFE0F?|\u2764\uFE0F?\u200D(?:\uD83D\uDC8B\u200D)?\uD83E\uDDD1\uD83C[\uDFFB\uDFFC\uDFFE\uDFFF]|\uD83C[\uDF3E\uDF73\uDF7C\uDF84\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D(?:[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uDC30\u200D\uD83E\uDDD1\uD83C[\uDFFB\uDFFC\uDFFE\uDFFF])|\uD83E(?:[\uDDAF\uDDBC\uDDBD](?:\u200D\u27A1\uFE0F?)?|[\uDDB0-\uDDB3\uDE70]|\uDD1D\u200D\uD83E\uDDD1\uD83C[\uDFFB-\uDFFF]|\uDEEF\u200D\uD83E\uDDD1\uD83C[\uDFFB\uDFFC\uDFFE\uDFFF])))?|\uDFFE(?:\u200D(?:[\u2695\u2696\u2708]\uFE0F?|\u2764\uFE0F?\u200D(?:\uD83D\uDC8B\u200D)?\uD83E\uDDD1\uD83C[\uDFFB-\uDFFD\uDFFF]|\uD83C[\uDF3E\uDF73\uDF7C\uDF84\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D(?:[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uDC30\u200D\uD83E\uDDD1\uD83C[\uDFFB-\uDFFD\uDFFF])|\uD83E(?:[\uDDAF\uDDBC\uDDBD](?:\u200D\u27A1\uFE0F?)?|[\uDDB0-\uDDB3\uDE70]|\uDD1D\u200D\uD83E\uDDD1\uD83C[\uDFFB-\uDFFF]|\uDEEF\u200D\uD83E\uDDD1\uD83C[\uDFFB-\uDFFD\uDFFF])))?|\uDFFF(?:\u200D(?:[\u2695\u2696\u2708]\uFE0F?|\u2764\uFE0F?\u200D(?:\uD83D\uDC8B\u200D)?\uD83E\uDDD1\uD83C[\uDFFB-\uDFFE]|\uD83C[\uDF3E\uDF73\uDF7C\uDF84\uDF93\uDFA4\uDFA8\uDFEB\uDFED]|\uD83D(?:[\uDCBB\uDCBC\uDD27\uDD2C\uDE80\uDE92]|\uDC30\u200D\uD83E\uDDD1\uD83C[\uDFFB-\uDFFE])|\uD83E(?:[\uDDAF\uDDBC\uDDBD](?:\u200D\u27A1\uFE0F?)?|[\uDDB0-\uDDB3\uDE70]|\uDD1D\u200D\uD83E\uDDD1\uD83C[\uDFFB-\uDFFF]|\uDEEF\u200D\uD83E\uDDD1\uD83C[\uDFFB-\uDFFE])))?))?|\uDEF1(?:\uD83C(?:\uDFFB(?:\u200D\uD83E\uDEF2\uD83C[\uDFFC-\uDFFF])?|\uDFFC(?:\u200D\uD83E\uDEF2\uD83C[\uDFFB\uDFFD-\uDFFF])?|\uDFFD(?:\u200D\uD83E\uDEF2\uD83C[\uDFFB\uDFFC\uDFFE\uDFFF])?|\uDFFE(?:\u200D\uD83E\uDEF2\uD83C[\uDFFB-\uDFFD\uDFFF])?|\uDFFF(?:\u200D\uD83E\uDEF2\uD83C[\uDFFB-\uDFFE])?))?)/g;
    };
  }
});

// src/main.ts
var main_exports = {};
__export(main_exports, {
  configPaths: () => configPaths,
  doctorDepsFromEnv: () => doctorDepsFromEnv,
  pluginConfigPaths: () => pluginConfigPaths,
  quotaCacheNeedsRefresh: () => quotaCacheNeedsRefresh,
  quotaCacheReadCandidates: () => quotaCacheReadCandidates,
  quotaCacheWritePath: () => quotaCacheWritePath,
  renderStatusline: () => renderStatusline,
  runCli: () => runCli,
  sameFrameRefreshBudgetMs: () => sameFrameRefreshBudgetMs,
  stdinTimeoutMs: () => stdinTimeoutMs,
  userConfigPath: () => userConfigPath,
  version: () => version
});
module.exports = __toCommonJS(main_exports);
var import_node_fs9 = __toESM(require("node:fs"));
var import_node_os4 = __toESM(require("node:os"));
var import_node_path8 = __toESM(require("node:path"));
var import_node_child_process3 = require("node:child_process");
var import_node_crypto2 = require("node:crypto");
var import_node_stream = require("node:stream");

// src/config.ts
var import_node_fs = __toESM(require("node:fs"));
function defaultConfig() {
  return {
    showModel: true,
    showProgressBar: true,
    multiline: true,
    color: true,
    showGitBranch: true,
    showCWD: true,
    showAgentState: true,
    showCost: true,
    showTitle: false,
    titleSource: "title",
    titleMaxColumns: 24,
    titlePriority: "low",
    showMode: true,
    showIcons: true,
    showTokens: false,
    showTokenSpeed: false,
    contextValue: "percent",
    usageValue: "remaining",
    showQuotaLabels: false,
    wideLayout: false,
    showConversationId: false,
    debug: false
  };
}
function loadFromPaths(paths) {
  for (const configPath of paths) {
    let raw;
    try {
      raw = import_node_fs.default.readFileSync(configPath, "utf8");
    } catch {
      continue;
    }
    return parseConfig(raw);
  }
  return defaultConfig();
}
function parseConfig(raw) {
  try {
    return merge(defaultConfig(), JSON.parse(stripBom(raw)));
  } catch {
    return defaultConfig();
  }
}
function stripBom(text) {
  return text.startsWith("\uFEFF") ? text.slice(1) : text;
}
function parseJsonc(text) {
  const raw = stripBom(text);
  try {
    return JSON.parse(raw);
  } catch {
    return JSON.parse(dropTrailingCommas(blankComments(raw)));
  }
}
function blankComments(text) {
  let out = "";
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    if (c === '"') {
      const end = stringEnd(text, i);
      out += text.slice(i, end);
      i = end;
    } else if (c === "/" && text[i + 1] === "/") {
      const nl = text.indexOf("\n", i);
      i = nl === -1 ? text.length : nl;
    } else if (c === "/" && text[i + 1] === "*") {
      const close = text.indexOf("*/", i + 2);
      if (close === -1) throw new SyntaxError("unterminated comment");
      out += " ";
      i = close + 2;
    } else {
      out += c;
      i++;
    }
  }
  return out;
}
function dropTrailingCommas(text) {
  let out = "";
  let last = "";
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    if (c === '"') {
      const end = stringEnd(text, i);
      out += text.slice(i, end);
      last = '"';
      i = end;
      continue;
    }
    if (c === "," && last !== "" && !"{[,".includes(last)) {
      let j = i + 1;
      while (j < text.length && /\s/.test(text[j])) j++;
      if (text[j] === "}" || text[j] === "]") {
        i = j;
        continue;
      }
    }
    out += c;
    if (!/\s/.test(c)) last = c;
    i++;
  }
  return out;
}
function stringEnd(text, start) {
  let i = start + 1;
  while (i < text.length) {
    if (text[i] === "\\") i += 2;
    else if (text[i++] === '"') return i;
  }
  return text.length;
}
function merge(base, patch) {
  if (typeof patch.show_model === "boolean") base.showModel = patch.show_model;
  if (typeof patch.show_progress_bar === "boolean") base.showProgressBar = patch.show_progress_bar;
  if (typeof patch.multiline === "boolean") base.multiline = patch.multiline;
  if (typeof patch.color === "boolean") base.color = patch.color;
  if (typeof patch.show_git_branch === "boolean") base.showGitBranch = patch.show_git_branch;
  if (typeof patch.show_cwd === "boolean") base.showCWD = patch.show_cwd;
  if (typeof patch.show_agent_state === "boolean") base.showAgentState = patch.show_agent_state;
  if (typeof patch.show_cost === "boolean") base.showCost = patch.show_cost;
  if (typeof patch.show_title === "boolean") base.showTitle = patch.show_title;
  if (patch.title_source === "title" || patch.title_source === "auto" || patch.title_source === "first_prompt" || patch.title_source === "both") {
    base.titleSource = patch.title_source;
  }
  if (typeof patch.title_max_columns === "number" && Number.isFinite(patch.title_max_columns) && patch.title_max_columns >= 8) {
    base.titleMaxColumns = Math.min(200, Math.trunc(patch.title_max_columns));
  }
  if (patch.title_priority === "low" || patch.title_priority === "high") {
    base.titlePriority = patch.title_priority;
  }
  if (typeof patch.show_mode === "boolean") base.showMode = patch.show_mode;
  if (typeof patch.show_icons === "boolean") base.showIcons = patch.show_icons;
  if (typeof patch.show_tokens === "boolean") base.showTokens = patch.show_tokens;
  if (typeof patch.show_token_speed === "boolean") base.showTokenSpeed = patch.show_token_speed;
  if (typeof patch.context_value === "string" && patch.context_value !== "") base.contextValue = patch.context_value;
  if (typeof patch.usage_value === "string" && patch.usage_value !== "") base.usageValue = patch.usage_value;
  if (typeof patch.show_quota_labels === "boolean") base.showQuotaLabels = patch.show_quota_labels;
  if (typeof patch.wide_layout === "boolean") base.wideLayout = patch.wide_layout;
  if (typeof patch.show_conversation_id === "boolean") base.showConversationId = patch.show_conversation_id;
  if (typeof patch.debug === "boolean") base.debug = patch.debug;
  return base;
}

// src/daemon.ts
var import_node_fs2 = __toESM(require("node:fs"));
var import_node_http = __toESM(require("node:http"));
var import_node_crypto = require("node:crypto");
var import_node_path = __toESM(require("node:path"));
var defaultDaemonIdleMs = 30 * 60 * 1e3;
var maxPayloadBytes = 256 * 1024;
function daemonDirectory(env = process.env) {
  const base = env.XDG_CACHE_HOME && import_node_path.default.isAbsolute(env.XDG_CACHE_HOME) ? env.XDG_CACHE_HOME : import_node_path.default.join(env.HOME ?? "", ".cache");
  return import_node_path.default.join(base, "agy-hud", "d");
}
function control(socketPath, action, onRefused) {
  return new Promise((resolve) => {
    const req = import_node_http.default.request({
      socketPath,
      method: action === "health" ? "GET" : "POST",
      path: "/" + action,
      agent: false
    });
    const timer = setTimeout(() => finish(false), 300);
    function finish(ok) {
      clearTimeout(timer);
      req.destroy();
      resolve(ok);
    }
    req.once("error", (error) => {
      if (error.code === "ECONNREFUSED") onRefused?.();
      finish(false);
    });
    req.once("response", (res) => {
      let body = "";
      res.on("data", (chunk) => {
        body += chunk;
        if (body.length > 7) finish(false);
      });
      res.once("error", () => finish(false));
      res.once("end", () => finish(res.statusCode === 200 && body === "agy-hud"));
    });
    req.end();
  });
}
function privateDirectory(dir) {
  const info = import_node_fs2.default.lstatSync(dir);
  return info.isDirectory() && info.uid === process.getuid?.() && (info.mode & 511) === 448;
}
async function stopDaemons() {
  const explicit = process.env.AGY_HUD_DAEMON_SOCKET;
  if (process.platform === "win32") throw new Error("Unix socket required");
  const dir = explicit ? import_node_path.default.dirname(explicit) : daemonDirectory();
  if (!import_node_fs2.default.existsSync(dir)) return;
  if (!privateDirectory(dir)) throw new Error("Expected a private daemon directory");
  const sockets = explicit ? [explicit] : import_node_fs2.default.readdirSync(dir).filter((name) => /^[0-9]{1,10}\.sock$/.test(name)).map((name) => import_node_path.default.join(dir, name));
  const results = await Promise.all(sockets.map(async (file) => {
    const info = import_node_fs2.default.lstatSync(file, { throwIfNoEntry: false });
    if (!info?.isSocket() || info.uid !== process.getuid?.()) return true;
    let stale = false;
    if (await control(file, "health", () => {
      stale = true;
    })) return control(file, "stop");
    if (stale) for (const leftover of [file, file + ".key"]) import_node_fs2.default.rmSync(leftover, { force: true });
    return stale;
  }));
  if (results.includes(false)) throw new Error("Some daemon sockets did not respond");
}
function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > limit) {
        req.removeAllListeners("data");
        req.resume();
        resolve(null);
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (size <= limit) resolve(Buffer.concat(chunks).toString("utf8"));
    });
    req.on("error", reject);
  });
}
function mtimeMs(filePath) {
  if (!filePath) return null;
  try {
    return import_node_fs2.default.statSync(filePath).mtimeMs;
  } catch {
    return null;
  }
}
function removeAbandonedInput(dir) {
  try {
    for (const name of import_node_fs2.default.readdirSync(dir)) {
      const file = import_node_path.default.join(dir, name);
      if (/^\.input\.\d+$/.test(name) && Date.now() - (mtimeMs(file) ?? Date.now()) > 1e4) import_node_fs2.default.rmSync(file, { force: true });
    }
  } catch {
  }
}
async function startStatuslineDaemon(opts) {
  if (process.platform === "win32") {
    throw new Error("agy-hud daemon requires POSIX Unix domain sockets and is not supported on Windows.");
  }
  const { socketPath } = opts;
  if (!socketPath) throw new Error("Could not determine a socket path for agy-hud daemon.");
  const idleMs = opts.idleMs ?? defaultDaemonIdleMs;
  const limit = opts.maxBytes ?? maxPayloadBytes;
  const initialMtime = mtimeMs(opts.bundlePath);
  const dir = import_node_path.default.dirname(socketPath);
  const temporary = import_node_path.default.join(dir, "." + (0, import_node_crypto.randomBytes)(6).toString("hex"));
  if (Math.max(Buffer.byteLength(temporary), Buffer.byteLength(socketPath)) > 103) {
    throw new Error("Socket path too long");
  }
  import_node_fs2.default.mkdirSync(dir, { recursive: true, mode: 448 });
  if (!privateDirectory(dir)) throw new Error("Expected a private daemon directory");
  const previous = import_node_fs2.default.lstatSync(socketPath, { throwIfNoEntry: false });
  if (previous && !previous.isSocket()) throw new Error("Expected a socket");
  const finishLaunch = () => {
    try {
      import_node_fs2.default.rmdirSync(socketPath + ".start");
    } catch {
    }
  };
  if (previous && await control(socketPath, "health")) {
    finishLaunch();
    return null;
  }
  let inode;
  let monitor;
  const ownsSocket = () => import_node_fs2.default.lstatSync(socketPath, { throwIfNoEntry: false })?.ino === inode;
  let idleTimer;
  let closing = false;
  let resolveClosed;
  const closed = new Promise((r) => {
    resolveClosed = r;
  });
  const close = () => {
    if (closing) return closed;
    closing = true;
    if (idleTimer) clearTimeout(idleTimer);
    clearInterval(monitor);
    removeAbandonedInput(dir);
    try {
      if (ownsSocket()) {
        if (opts.environmentKey) import_node_fs2.default.rmSync(socketPath + ".key", { force: true });
        import_node_fs2.default.unlinkSync(socketPath);
      }
    } catch {
    }
    server.close(() => resolveClosed());
    server.closeIdleConnections?.();
    return closed;
  };
  const bumpIdle = () => {
    if (closing) return;
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      void close();
    }, idleMs);
  };
  const server = import_node_http.default.createServer({ maxHeaderSize: 256 * 1024 }, (req, res) => {
    if (req.url === "/health" && req.method === "GET") {
      res.end("agy-hud");
      return;
    }
    if (req.url === "/stop" && req.method === "POST") {
      res.end("agy-hud");
      void close();
      return;
    }
    bumpIdle();
    if (req.url !== "/statusline") {
      res.statusCode = 404;
      res.end();
      return;
    }
    if (req.method !== "POST") {
      res.statusCode = 405;
      res.end();
      return;
    }
    const header = (name) => {
      const value = req.headers[name];
      return typeof value === "string" ? Buffer.from(value, "latin1").toString("utf8") || void 0 : void 0;
    };
    const key = header("x-agy-hud-key");
    if (key !== void 0 && key !== opts.environmentKey) {
      res.writeHead(409).end();
      return;
    }
    readBody(req, limit).then(async (raw) => {
      if (raw === null) {
        res.statusCode = 413;
        res.end();
        return;
      }
      if (key) {
        try {
          JSON.parse(raw);
        } catch {
          res.writeHead(422).end();
          return;
        }
      }
      const out = await opts.renderRequest(raw, header("x-agy-hud-cwd"), header("x-agy-hud-path"));
      res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
      res.end(out);
      if (initialMtime !== null && mtimeMs(opts.bundlePath) !== initialMtime) {
        void close();
      }
    }).catch(() => {
      if (!res.headersSent) res.statusCode = 500;
      res.end();
    });
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(temporary, () => {
      server.removeListener("error", reject);
      resolve();
    });
  });
  try {
    import_node_fs2.default.chmodSync(temporary, 384);
    inode = import_node_fs2.default.lstatSync(temporary).ino;
    if (import_node_fs2.default.lstatSync(socketPath, { throwIfNoEntry: false })?.ino !== previous?.ino) {
      server.close();
      return null;
    }
    import_node_fs2.default.renameSync(temporary, socketPath);
    if (opts.environmentKey) {
      import_node_fs2.default.writeFileSync(temporary + ".key", opts.environmentKey + "\n", { mode: 384, flag: "wx" });
      import_node_fs2.default.renameSync(temporary + ".key", socketPath + ".key");
    }
    finishLaunch();
  } catch (error) {
    server.close();
    throw error;
  }
  removeAbandonedInput(dir);
  monitor = setInterval(() => {
    try {
      if (ownsSocket() && mtimeMs(opts.bundlePath) === initialMtime) return;
    } catch {
    }
    void close();
  }, 500);
  bumpIdle();
  return { socketPath, close, closed };
}

// src/quota.ts
var import_node_fs3 = __toESM(require("node:fs"));
function validQuotaAmount(amount) {
  return typeof amount === "number" && Number.isFinite(amount) && amount >= 0;
}
function formatQuotaAmount(amount) {
  if (amount > 0 && amount < 0.01) return "<0.01";
  const units = [[1, "", 1e6], [1e6, "M", 1e3], [1e9, "B", 1e3], [1e12, "T", 1e3]];
  for (const [size, suffix, limit] of units) {
    const value = Number((amount / size).toFixed(2));
    if (value < limit) return `${value}${suffix}`;
  }
  return ">999T";
}
function load(cachePath) {
  let raw;
  try {
    raw = import_node_fs3.default.readFileSync(cachePath, "utf8");
  } catch {
    return [null, false];
  }
  try {
    const cache = JSON.parse(raw);
    if (cache.models === null || typeof cache.models !== "object") {
      cache.models = {};
    }
    return [cache, true];
  } catch {
    return [null, false];
  }
}
function matchModel(cache, model) {
  if (!cache) {
    return [null, false];
  }
  if (Object.prototype.hasOwnProperty.call(cache.models, model)) {
    return [cache.models[model], true];
  }
  const needle = normalize(model);
  for (const [label, quota] of Object.entries(cache.models)) {
    const haystack = normalize(label);
    if (haystack.includes(needle) || needle.includes(haystack)) {
      return [quota, true];
    }
  }
  return [null, false];
}
function usagePercent(quota) {
  let remaining = quota.remainingFraction;
  if (remaining < 0) remaining = 0;
  if (remaining > 1) remaining = 1;
  return Math.trunc((1 - remaining) * 100 + 0.5);
}
var goZeroTimeMs = Date.parse("0001-01-01T00:00:00Z");
function isUnsetResetTime(resetMs) {
  return resetMs === 0 || resetMs === goZeroTimeMs;
}
function normalize(input) {
  let out = input.toLowerCase();
  for (const old of ["gemini", "(", ")", "-", "_"]) {
    out = out.split(old).join(" ");
  }
  return out.trim().split(/\s+/).filter(Boolean).join(" ");
}

// src/quotaProbe.ts
var import_node_fs4 = __toESM(require("node:fs"));
var import_node_http2 = __toESM(require("node:http"));
var import_node_https = __toESM(require("node:https"));
var import_node_path2 = __toESM(require("node:path"));
var import_node_child_process = require("node:child_process");
var loopbackRequestTimeoutMs = 1500;
var discoveryCommandTimeoutMs = 1e3;
var discoveryMaxBytes = 4 * 1024 * 1024;
var probeAuthRejected = /* @__PURE__ */ Symbol("agy-hud.probeAuthRejected");
function parseLanguageServerInfo(psOutput) {
  for (const line of psOutput.split(/\r?\n/)) {
    if (!line.includes("language_server") || !line.includes("--csrf_token")) {
      continue;
    }
    const parts = line.trim().split(/\s+/);
    const pid = parts.length > 1 ? parts[1] : "";
    const tokenMatch = line.match(/--csrf_token\s+([a-zA-Z0-9-]+)/);
    if (pid !== "" && /^\d+$/.test(pid) && tokenMatch) {
      return { pid, csrfToken: tokenMatch[1] };
    }
  }
  return null;
}
var agyCommand = /(?:^|\s)(?:\/\S+\/)?agy(?=\s|$)(?:\s+(\S+))?/;
function parseAgyServerInfos(psOutput) {
  const infos = [];
  for (const line of psOutput.split(/\r?\n/)) {
    const row = line.match(/^\s*\S+\s+(\d+)\s+(.+)$/);
    if (!row) continue;
    const command = row[2].match(agyCommand);
    if (command && command[1] !== "acp") {
      infos.push({ pid: row[1], csrfToken: "", kind: "agy" });
    }
  }
  return infos;
}
function parseListeningPorts(lsofOutput) {
  const ports = /* @__PURE__ */ new Set();
  for (const line of lsofOutput.split(/\r?\n/)) {
    if (!line.includes("LISTEN")) {
      continue;
    }
    const match = line.match(/(?:127\.0\.0\.1|localhost|\*|\[::1\]):(\d+)\b/);
    if (match) {
      ports.add(Number(match[1]));
    }
  }
  return [...ports];
}
function buildQuotaCache(rawResponse, now) {
  if (!isRecord(rawResponse)) {
    return null;
  }
  const userStatus = asRecord(rawResponse.userStatus);
  const email = typeof userStatus.email === "string" ? maskEmail(userStatus.email) : "masked@email.com";
  const planStatus = asRecord(userStatus.planStatus);
  const planInfo = asRecord(planStatus.planInfo);
  const planName = typeof planInfo.planName === "string" ? planInfo.planName : "Free";
  const cascade = asRecord(userStatus.cascadeModelConfigData);
  const configs = Array.isArray(cascade.clientModelConfigs) ? cascade.clientModelConfigs : [];
  const models = {};
  for (const item of configs) {
    const model = asRecord(item);
    const label = typeof model.label === "string" ? model.label : "";
    const quotaInfo2 = asRecord(model.quotaInfo);
    if (label === "" || Object.keys(quotaInfo2).length === 0) {
      continue;
    }
    const resetTime = typeof quotaInfo2.resetTime === "string" ? quotaInfo2.resetTime : "";
    const remainingFraction = typeof quotaInfo2.remainingFraction === "number" ? quotaInfo2.remainingFraction : resetTime === "" ? 1 : 0;
    models[label] = { remainingFraction, resetTime };
  }
  if (Object.keys(models).length === 0) {
    return null;
  }
  const cache = {
    timestamp: now.toISOString().replace(".000Z", "Z"),
    email,
    plan_name: planName,
    models
  };
  const lines = ["=== QUOTA SUMMARY ===", `Plan: ${planName}`, `Cache Timestamp: ${cache.timestamp}`];
  for (const [model, quota] of Object.entries(models)) {
    const usedPct = Math.trunc((1 - quota.remainingFraction) * 100 + 0.5);
    let line = `- ${model.padEnd(30, " ")} : Usage ${String(usedPct).padStart(3, " ")}%`;
    if (usedPct > 0 && quota.resetTime !== "") {
      line += ` | Reset ${quota.resetTime}`;
    }
    lines.push(line);
  }
  lines.push("=====================");
  return { cache, summary: lines.join("\n") };
}
async function refreshQuota(cachePath, runtime = defaultRuntime(), signal, commit = (save) => save()) {
  const aborted = { ok: false, message: "Quota refresh aborted." };
  if (signal?.aborted) return aborted;
  if ((runtime.platform ?? process.platform) === "win32") {
    return {
      ok: false,
      authRejected: true,
      message: "Loopback quota discovery needs ps and lsof, which Windows does not have, so quota comes from agy /usage."
    };
  }
  const hint = await loadServerHint(cachePath, runtime, signal);
  if (signal?.aborted) return aborted;
  if (hint) {
    const raw = await tryRequest(runtime, hint.port, "", signal);
    if (signal?.aborted) return aborted;
    const built = buildQuotaCache(raw, runtime.now());
    if (built) return commit(() => saveQuotaCache(cachePath, built, runtime));
    saveServerHint(cachePath, null, runtime);
  }
  let psOutput;
  try {
    psOutput = await runtime.ps(signal);
  } catch (error) {
    if (signal?.aborted) return aborted;
    return { ok: false, message: `Could not list running processes: ${error instanceof Error ? error.message : String(error)}` };
  }
  if (signal?.aborted) return aborted;
  const languageServer = parseLanguageServerInfo(psOutput);
  const candidates = [...parseAgyServerInfos(psOutput), ...languageServer ? [languageServer] : []];
  if (candidates.length === 0) {
    return { ok: false, message: "No running language_server or agy quota server found." };
  }
  let sawPort = false;
  let sawLsofSuccess = false;
  let sawResponse = false;
  let sawAuthRejection = false;
  for (const info of candidates) {
    if (signal?.aborted) return aborted;
    const identity = info.kind === "agy" ? await processIdentity(runtime, info.pid, signal) : null;
    if (signal?.aborted) return aborted;
    let ports;
    try {
      ports = parseListeningPorts(await runtime.lsof(info.pid, signal));
    } catch {
      if (signal?.aborted) return aborted;
      continue;
    }
    if (signal?.aborted) return aborted;
    sawLsofSuccess = true;
    if (ports.length > 0) {
      sawPort = true;
    }
    for (const port of ports) {
      if (signal?.aborted) return aborted;
      const rawResponse = await tryRequest(runtime, port, info.csrfToken, signal);
      if (signal?.aborted) return aborted;
      if (rawResponse === probeAuthRejected) {
        sawAuthRejection = true;
        continue;
      }
      if (rawResponse) sawResponse = true;
      const built = buildQuotaCache(rawResponse, runtime.now());
      if (built) {
        return commit(() => {
          const result = saveQuotaCache(cachePath, built, runtime);
          if (identity) {
            saveServerHint(cachePath, { pid: info.pid, port, identity, discoveredAt: runtime.now().toISOString() }, runtime);
          }
          return result;
        });
      }
    }
  }
  if (!sawPort) {
    if (!sawLsofSuccess) {
      return {
        ok: false,
        discoveryFailed: true,
        message: "Could not inspect listening ports with lsof; falling back to agy /usage."
      };
    }
    return { ok: false, message: "No listening ports found on quota server." };
  }
  if (!sawResponse && sawAuthRejection) {
    return {
      ok: false,
      authRejected: true,
      message: "The quota server rejected GetUserStatus as unauthenticated (missing CSRF token). Newer Antigravity CLI releases require a token the status line does not receive, so the HUD shows the quota from the status-line payload only."
    };
  }
  if (!sawResponse) {
    return { ok: false, message: "Failed to query GetUserStatus from all identified ports." };
  }
  return { ok: false, message: "GetUserStatus returned malformed quota data." };
}
function saveQuotaCache(cachePath, built, runtime) {
  runtime.mkdir(import_node_path2.default.dirname(cachePath));
  runtime.writeFile(cachePath, `${JSON.stringify(built.cache, null, 2)}
`);
  return {
    ok: true,
    message: `Successfully cached processed quota data to ${cachePath}`,
    cachePath,
    summary: built.summary
  };
}
async function loadServerHint(cachePath, runtime, signal) {
  try {
    const raw = runtime.readFile?.(`${cachePath}.server.json`);
    if (!raw || raw.length > 4096) return null;
    const hint = JSON.parse(raw);
    if (!hint || typeof hint.pid !== "string" || !/^[1-9]\d{0,9}$/.test(hint.pid) || Number(hint.pid) > 2147483647 || !Number.isInteger(hint.port) || hint.port < 1 || hint.port > 65535 || typeof hint.identity !== "string" || hint.identity === "" || typeof hint.discoveredAt !== "string") return null;
    const age = runtime.now().getTime() - Date.parse(hint.discoveredAt);
    if (!Number.isFinite(age) || age < 0 || age >= 5 * 60 * 1e3) return null;
    if (await processIdentity(runtime, hint.pid, signal) !== hint.identity) return null;
    if (signal?.aborted) return null;
    const command = (await runtime.processCommand?.(hint.pid, signal))?.trim().match(agyCommand);
    return command?.index === 0 && command[1] !== "acp" ? hint : null;
  } catch {
    return null;
  }
}
async function processIdentity(runtime, pid, signal) {
  try {
    return await runtime.processIdentity?.(pid, signal) || null;
  } catch {
    return null;
  }
}
function saveServerHint(cachePath, hint, runtime) {
  try {
    runtime.writeFile(`${cachePath}.server.json`, `${JSON.stringify(hint)}
`);
  } catch {
  }
}
async function tryRequest(runtime, port, csrfToken, signal) {
  try {
    return await runtime.request(port, csrfToken, signal);
  } catch {
    return null;
  }
}
function runDiscoveryCommand(file, args, options = {}) {
  const { timeoutMs = discoveryCommandTimeoutMs, env, signal, acceptNonZeroExit = false } = options;
  if (signal?.aborted) {
    return Promise.reject(new Error(`${file} aborted`));
  }
  return new Promise((resolve, reject) => {
    const detached = process.platform !== "win32";
    const child = (0, import_node_child_process.spawn)(file, args, {
      env,
      stdio: ["ignore", "pipe", "ignore"],
      detached,
      windowsHide: true
    });
    const chunks = [];
    let size = 0;
    let settled = false;
    const killChild = () => {
      if (child.pid === void 0) return;
      if (detached) {
        try {
          process.kill(-child.pid, "SIGKILL");
          return;
        } catch {
        }
      }
      try {
        child.kill("SIGKILL");
      } catch {
      }
    };
    const cleanup = () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
    };
    const fail = (error) => {
      if (settled) return;
      settled = true;
      cleanup();
      killChild();
      child.stdout?.destroy();
      if (child.pid !== void 0) {
        child.unref();
      }
      reject(error);
    };
    const onAbort = () => {
      fail(new Error(`${file} aborted`));
    };
    const timer = setTimeout(() => {
      fail(new Error(`${file} timed out after ${timeoutMs} ms`));
    }, timeoutMs);
    signal?.addEventListener("abort", onAbort, { once: true });
    child.stdout?.on("data", (chunk) => {
      if (settled) return;
      if (size + chunk.length > discoveryMaxBytes) {
        fail(new Error(`${file} output exceeded ${discoveryMaxBytes} bytes`));
        return;
      }
      chunks.push(chunk);
      size += chunk.length;
    });
    child.on("error", (error) => {
      fail(error instanceof Error ? error : new Error(String(error)));
    });
    child.on("close", (code, sig) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (sig === null && (code === 0 || acceptNonZeroExit && code !== null)) {
        resolve(Buffer.concat(chunks).toString("utf8"));
      } else {
        reject(new Error(`${file} failed (${sig ? `signal ${sig}` : `exit ${code}`})`));
      }
    });
  });
}
function defaultRuntime() {
  return {
    ps: (signal) => runDiscoveryCommand("ps", ["auxww"], { signal }),
    // lsof exits 1 both when a process has no matching TCP sockets and when a pid disappears.
    // Treat any normal exit as a completed lookup (parsing stdout, empty = no ports), and only
    // classify timeouts, aborts, spawn errors (e.g. ENOENT), or signal kills as discovery failures.
    lsof: (pid, signal) => runDiscoveryCommand("lsof", ["-nP", "-iTCP", "-a", "-p", pid], { signal, acceptNonZeroExit: true }),
    request: queryLanguageServer,
    now: () => /* @__PURE__ */ new Date(),
    readFile: (filePath) => import_node_fs4.default.readFileSync(filePath, "utf8"),
    processIdentity: async (pid, signal) => {
      const identity = (await runDiscoveryCommand("ps", ["-p", pid, "-o", "lstart=", "-o", "comm="], {
        env: { ...process.env, LC_ALL: "C" },
        signal
      })).trim();
      const match = identity.match(/^\w{3}\s+\w{3}\s+\d{1,2}\s+\d{2}:\d{2}:\d{2}\s+\d{4}\s+(.+)$/);
      return match && import_node_path2.default.basename(match[1]) === "agy" ? identity : null;
    },
    processCommand: (pid, signal) => runDiscoveryCommand("ps", ["-ww", "-p", pid, "-o", "args="], { signal }),
    // The cache carries a masked email, plan name, and per-model quota, so keep it private instead
    // of leaving it world-readable under the default umask.
    writeFile: (filePath, data) => import_node_fs4.default.writeFileSync(filePath, data, { encoding: "utf8", mode: 384 }),
    mkdir: (dirPath) => import_node_fs4.default.mkdirSync(dirPath, { recursive: true, mode: 448 })
  };
}
async function queryLanguageServer(port, csrfToken, signal, timeoutMs = loopbackRequestTimeoutMs) {
  if (signal?.aborted) return null;
  const endpoint = `/exa.language_server_pb.LanguageServerService/GetUserStatus`;
  const headers = {
    "Content-Type": "application/json",
    "Connect-Protocol-Version": "1"
  };
  if (csrfToken !== "") {
    headers["X-Codeium-Csrf-Token"] = csrfToken;
  }
  const httpsResult = await requestJson(import_node_https.default, {
    protocol: "https:",
    hostname: "127.0.0.1",
    port,
    path: endpoint,
    method: "POST",
    headers,
    rejectUnauthorized: false,
    signal
  }, timeoutMs);
  if (signal?.aborted) return null;
  if (httpsResult !== null) {
    return httpsResult;
  }
  return requestJson(import_node_http2.default, {
    protocol: "http:",
    hostname: "127.0.0.1",
    port,
    path: endpoint,
    method: "POST",
    headers,
    signal
  }, timeoutMs);
}
function requestJson(mod, options, timeoutMs) {
  return new Promise((outerResolve) => {
    let timer;
    const resolve = (value) => {
      clearTimeout(timer);
      outerResolve(value);
    };
    const req = mod.request(options, (res) => {
      const chunks = [];
      res.on("close", () => {
        if (!res.complete) resolve(null);
      });
      res.on("error", () => resolve(null));
      res.on("data", (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
      res.on("end", () => {
        if (res.statusCode === 401) {
          resolve(probeAuthRejected);
          return;
        }
        if (!res.statusCode || res.statusCode < 200 || res.statusCode >= 300) {
          resolve(null);
          return;
        }
        try {
          resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
        } catch {
          resolve(null);
        }
      });
    });
    timer = setTimeout(() => {
      req.destroy();
      resolve(null);
    }, timeoutMs);
    req.on("error", () => resolve(null));
    req.write("{}");
    req.end();
  });
}
function maskEmail(email) {
  const at = email.indexOf("@");
  if (at < 0) {
    return "masked@email.com";
  }
  return `${email.slice(0, 3)}***${email.slice(at)}`;
}
function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function asRecord(value) {
  return isRecord(value) ? value : {};
}

// src/cliVersion.ts
function cliAtLeast(version2, major, minor, patch) {
  if (typeof version2 !== "string" || !/^v?\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(version2)) return false;
  const [a, b, c] = version2.replace(/^v/, "").split(".").map(Number);
  return a !== major ? a > major : b !== minor ? b > minor : c >= patch;
}

// src/usageCommand.ts
var import_node_fs5 = __toESM(require("node:fs"));
var import_node_os = __toESM(require("node:os"));
var import_node_path3 = __toESM(require("node:path"));
var import_node_child_process2 = require("node:child_process");
var usageArgs = ["-p", "/usage", "--output-format", "json", "--print-timeout", "30s"];
async function queryUsage(runner = runAgy) {
  const env = { ...process.env, AGY_HUD_NESTED: "1", AGY_CLI_DISABLE_AUTO_UPDATE: "true" };
  const probe = await runner(["--version"], env, { timeoutMs: 2e3, maxBytes: 1024 });
  const modern = probe.code === 0 && !probe.timedOut && !probe.error && cliAtLeast(probe.stdout.trim(), 1, 5, 22);
  const result = await runner(modern ? ["usage", "--json"] : usageArgs, env);
  if (result.error !== void 0) {
    return { ok: false, message: "agy /usage failed: could not start agy." };
  }
  if (result.timedOut) {
    return { ok: false, message: "agy /usage failed: timed out." };
  }
  if (result.code !== 0) {
    return { ok: false, message: `agy /usage failed: exit ${result.code ?? "signal"}.` };
  }
  const quota = parseUsageOutput(result.stdout);
  if (quota === null) {
    return { ok: false, message: "agy /usage failed: unreadable output." };
  }
  return { ok: true, quota };
}
function parseUsageOutput(stdout) {
  let parsed;
  try {
    parsed = JSON.parse(stdout);
  } catch {
    return null;
  }
  const groups = record(record(record(parsed).command).data).groups;
  if (!Array.isArray(groups)) {
    return null;
  }
  const quota = {};
  for (const group of groups) {
    const buckets = record(group).buckets;
    if (!Array.isArray(buckets)) continue;
    for (const raw of buckets) {
      const bucket = record(raw);
      const id = bucket.id;
      const fraction = bucket.remaining_fraction;
      const amount = bucket.remaining_amount;
      const reset = bucket.reset_time;
      if (typeof id !== "string" || !/^[a-z0-9][a-z0-9_-]{0,39}$/.test(id)) continue;
      if (bucket.disabled === true) {
        quota[id] = { disabled: true };
        continue;
      }
      if (reset !== void 0 && (typeof reset !== "string" || !Number.isFinite(Date.parse(reset)))) continue;
      const timing = reset === void 0 ? {} : { reset_time: reset };
      if (typeof fraction === "number" && Number.isFinite(fraction) && fraction >= 0 && fraction <= 1) {
        quota[id] = { remaining_fraction: fraction, ...timing };
      } else if (validQuotaAmount(amount)) {
        quota[id] = { remaining_amount: amount, ...timing };
      }
    }
  }
  return Object.keys(quota).length > 0 ? quota : null;
}
var scratchPrefix = "agy-hud-usage-";
var staleScratchMs = 60 * 60 * 1e3;
function runAgy(args, env, options = {}) {
  const { command = "agy", timeoutMs = 45 * 1e3, maxBytes = 1024 * 1024, platform = process.platform } = options;
  return new Promise((resolve) => {
    let scratch;
    try {
      sweepStaleScratch(import_node_os.default.tmpdir());
      scratch = import_node_fs5.default.mkdtempSync(import_node_path3.default.join(import_node_os.default.tmpdir(), scratchPrefix));
    } catch (error) {
      resolve({ code: null, stdout: "", timedOut: false, error: String(error) });
      return;
    }
    const chunks = [];
    let size = 0;
    let timedOut = false;
    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      child.stdout.destroy();
      try {
        import_node_fs5.default.rmSync(scratch, { recursive: true, force: true });
      } catch {
      }
      resolve(result);
    };
    const detached = platform !== "win32";
    const child = (0, import_node_child_process2.spawn)(command, args, { cwd: scratch, env, stdio: ["ignore", "pipe", "ignore"], detached, windowsHide: true });
    let treeKillStarted = false;
    const killGroup = () => {
      if (platform === "win32") {
        if (treeKillStarted) return;
        treeKillStarted = true;
        killWindowsTree(child);
        return;
      }
      try {
        if (child.pid !== void 0) process.kill(-child.pid, "SIGKILL");
      } catch {
        child.kill("SIGKILL");
      }
    };
    const timer = setTimeout(() => {
      timedOut = true;
      killGroup();
    }, timeoutMs);
    child.stdout.on("data", (chunk) => {
      if (size + chunk.length > maxBytes) {
        chunks.push(chunk.subarray(0, maxBytes - size));
        size = maxBytes;
        killGroup();
        return;
      }
      chunks.push(chunk);
      size += chunk.length;
    });
    child.on("error", (error) => finish({ code: null, stdout: "", timedOut: false, error: String(error) }));
    child.on("close", (code) => finish({ code, stdout: Buffer.concat(chunks).toString("utf8"), timedOut }));
    child.on("exit", (code) => {
      setTimeout(() => {
        if (settled) return;
        killGroup();
        finish({ code, stdout: Buffer.concat(chunks).toString("utf8"), timedOut });
      }, 500).unref();
    });
  });
}
function record(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value : {};
}
function killWindowsTree(child) {
  if (child.pid === void 0 || child.exitCode !== null || child.signalCode !== null) return;
  const systemRoot = process.env.SystemRoot || process.env.windir || "C:\\Windows";
  const taskkill = import_node_path3.default.win32.join(systemRoot, "System32", "taskkill.exe");
  let ended = false;
  try {
    const result = (0, import_node_child_process2.spawnSync)(taskkill, ["/T", "/F", "/PID", String(child.pid)], { stdio: "ignore", windowsHide: true, timeout: 5e3 });
    ended = result.error === void 0 && result.status === 0;
  } catch {
  }
  if (!ended) child.kill("SIGKILL");
}
function sweepStaleScratch(root, now = Date.now()) {
  let names;
  try {
    names = import_node_fs5.default.readdirSync(root);
  } catch {
    return;
  }
  for (const name of names) {
    if (!name.startsWith(scratchPrefix)) continue;
    const dir = import_node_path3.default.join(root, name);
    try {
      const stat = import_node_fs5.default.lstatSync(dir);
      if (!stat.isDirectory() || now - stat.mtimeMs < staleScratchMs) continue;
      import_node_fs5.default.rmSync(dir, { recursive: true, force: true });
    } catch {
    }
  }
}

// src/gitinfo.ts
var import_node_fs6 = __toESM(require("node:fs"));
var import_node_path4 = __toESM(require("node:path"));
function branch(cwd) {
  if (cwd === "") {
    return "";
  }
  let dir;
  try {
    dir = import_node_path4.default.resolve(cwd);
  } catch {
    dir = cwd;
  }
  for (let i = 0; i < 8; i++) {
    const raw = readHEAD(dir);
    if (raw !== null) {
      return parseHEAD(raw.trim());
    }
    const parent = import_node_path4.default.dirname(dir);
    if (parent === dir) {
      break;
    }
    dir = parent;
  }
  return "";
}
function readHEAD(dir) {
  const gitPath = import_node_path4.default.join(dir, ".git");
  let stat;
  try {
    stat = import_node_fs6.default.statSync(gitPath);
  } catch {
    return null;
  }
  if (stat.isDirectory()) {
    try {
      return import_node_fs6.default.readFileSync(import_node_path4.default.join(gitPath, "HEAD"), "utf8");
    } catch {
      return null;
    }
  }
  let raw;
  try {
    raw = import_node_fs6.default.readFileSync(gitPath, "utf8");
  } catch {
    return null;
  }
  let gitDir = parseGitDirFile(raw.trim());
  if (gitDir === "") {
    return null;
  }
  if (!import_node_path4.default.isAbsolute(gitDir)) {
    gitDir = import_node_path4.default.join(dir, gitDir);
  }
  try {
    return import_node_fs6.default.readFileSync(import_node_path4.default.join(gitDir, "HEAD"), "utf8");
  } catch {
    return null;
  }
}
function parseGitDirFile(raw) {
  if (!raw.startsWith("gitdir:")) {
    return "";
  }
  return raw.slice("gitdir:".length).trim();
}
function parseHEAD(head) {
  if (head.startsWith("ref:")) {
    const ref = head.slice("ref:".length).trim();
    if (ref.startsWith("refs/heads/")) {
      return ref.slice("refs/heads/".length);
    }
    return import_node_path4.default.basename(ref);
  }
  if (head.length > 7) {
    return head.slice(0, 7);
  }
  return head;
}

// src/ansi.ts
var import_string_width = __toESM(require_string_width());
var import_strip_ansi = __toESM(require_strip_ansi());
var import_emoji_regex = __toESM(require_emoji_regex2());
var graphemes = new Intl.Segmenter(void 0, { granularity: "grapheme" });
var emoji = (0, import_emoji_regex.default)();
function strip(input) {
  return (0, import_strip_ansi.default)(input);
}
function visibleLen(input) {
  const text = strip(input).replace(emoji, "  ").replace(/[\p{Mark}\p{Default_Ignorable_Code_Point}]/gu, "");
  return (0, import_string_width.default)(text);
}
function truncateColumns(input, width) {
  let result = "";
  let columns = 0;
  for (const { segment } of graphemes.segment(strip(input))) {
    const next = visibleLen(segment);
    if (columns + next > width) break;
    result += segment;
    columns += next;
  }
  return result;
}

// src/summary.ts
var import_node_fs7 = __toESM(require("node:fs"));
var import_node_os2 = __toESM(require("node:os"));
var import_node_path5 = __toESM(require("node:path"));
var safeConversationId = /^[0-9A-Za-z_-]{1,128}$/;
var titleConversationId = /^[0-9a-z][0-9a-z_-]{0,127}$/;
function sanitizeTitleText(raw) {
  if (typeof raw !== "string") return "";
  const text = raw.replace(new RegExp("\\p{Cc}", "gu"), " ").replace(new RegExp("(?![\\u200C\\u200D\\u{E0020}-\\u{E007F}])\\p{Cf}", "gu"), "").trim().split(/\s+/).filter(Boolean).join(" ");
  return visibleLen(text) > 0 ? text : "";
}
function extractUserRequest(content) {
  const reqMatch = content.match(/<USER_REQUEST>\s*([\s\S]*?)\s*<\/USER_REQUEST>/);
  let body;
  if (reqMatch && reqMatch[1]) {
    body = reqMatch[1];
  } else {
    const openIdx = content.indexOf("<USER_REQUEST>");
    if (openIdx >= 0) {
      body = content.slice(openIdx + "<USER_REQUEST>".length);
    } else {
      body = content.replace(/<ADDITIONAL_METADATA>[\s\S]*?<\/ADDITIONAL_METADATA>/g, " ").replace(/<USER_SETTINGS_CHANGE>[\s\S]*?<\/USER_SETTINGS_CHANGE>/g, " ");
    }
  }
  return sanitizeTitleText(body.replace(/https?:\/\/(?:www\.)?/gi, ""));
}
function resolveTranscriptPath(conversationId, homedir = import_node_os2.default.homedir(), brainDir) {
  if (typeof conversationId !== "string" || !safeConversationId.test(conversationId)) {
    return null;
  }
  const base = brainDir || (homedir ? import_node_path5.default.join(homedir, ".gemini", "antigravity-cli", "brain") : "");
  return base ? import_node_path5.default.join(base, conversationId, ".system_generated", "logs", "transcript.jsonl") : null;
}
function decodeCutContent(line) {
  if (!line.trimStart().startsWith("{")) return "";
  const tokens = /([{}\[\]])|"((?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*)(")?(\s*:)?/g;
  const stringValue = /\s*"((?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*)(")?/y;
  let depth = 0;
  let type;
  let content = "";
  for (const match of line.matchAll(tokens)) {
    const [token, delimiter, value, closingQuote, colon] = match;
    if (delimiter) {
      depth += delimiter === "{" || delimiter === "[" ? 1 : -1;
      if (depth === 0) break;
    } else if (!closingQuote) {
      break;
    } else if (depth === 1 && colon) {
      const key = JSON.parse('"' + value + '"');
      if (key !== "type" && key !== "content") continue;
      stringValue.lastIndex = match.index + token.length;
      const field = stringValue.exec(line);
      if (key === "type") type = field?.[2] ? JSON.parse('"' + field[1] + '"') : void 0;
      else content = field ? JSON.parse('"' + field[1] + '"') : "";
    }
  }
  return type === "USER_INPUT" ? content : "";
}
function readFirstUserPrompt(conversationId, opts = {}) {
  const transcriptPath = resolveTranscriptPath(conversationId, opts.homedir, opts.brainDir);
  if (!transcriptPath) return "";
  const maxBytes = opts.maxBytes ?? 16384;
  let fd;
  try {
    fd = import_node_fs7.default.openSync(transcriptPath, "r");
    const buf = Buffer.alloc(maxBytes);
    const bytesRead = import_node_fs7.default.readSync(fd, buf, 0, buf.length, 0);
    if (bytesRead <= 0) return "";
    const lines = buf.toString("utf8", 0, bytesRead).split("\n");
    for (const [index, line] of lines.entries()) {
      if (!line.trim()) continue;
      try {
        const entry = JSON.parse(line);
        if (entry && entry.type === "USER_INPUT" && typeof entry.content === "string") {
          const text = extractUserRequest(entry.content);
          if (text !== "") return text;
        }
      } catch {
        if (bytesRead === maxBytes && index === lines.length - 1) {
          return extractUserRequest(decodeCutContent(line));
        }
      }
    }
  } catch {
    return "";
  } finally {
    if (fd !== void 0) {
      try {
        import_node_fs7.default.closeSync(fd);
      } catch {
      }
    }
  }
  return "";
}
function titlesDir(env = process.env, homedir = import_node_os2.default.homedir()) {
  const explicit = env.AGY_HUD_TITLES_DIR;
  if (explicit) {
    return explicit;
  }
  const xdg = env.XDG_CONFIG_HOME;
  if (xdg && import_node_path5.default.isAbsolute(xdg)) {
    return import_node_path5.default.join(xdg, "agy-hud", "titles");
  }
  if (!homedir) {
    return "";
  }
  return import_node_path5.default.join(homedir, ".config", "agy-hud", "titles");
}
var titleExt = ".txt";
function titlePath(conversationId, dir) {
  if (!titleConversationId.test(conversationId)) {
    throw new Error("Invalid conversation ID.");
  }
  if (!dir) {
    throw new Error("Could not determine the custom titles directory.");
  }
  return import_node_path5.default.join(dir, conversationId + titleExt);
}
function isMissing(error) {
  return error.code === "ENOENT";
}
function readCustomTitle(conversationId, dir) {
  return sanitizeTitleText(stripBom(import_node_fs7.default.readFileSync(titlePath(conversationId, dir), "utf8")));
}
function getCustomTitle(conversationId, dir) {
  try {
    return readCustomTitle(conversationId, dir);
  } catch (error) {
    if (isMissing(error)) return "";
    throw error;
  }
}
function setCustomTitle(conversationId, title2, dir) {
  const filePath = titlePath(conversationId, dir);
  const clean = sanitizeTitleText(title2);
  if (clean === "") {
    throw new Error("Summary text must not be empty.");
  }
  import_node_fs7.default.mkdirSync(dir, { recursive: true, mode: 448 });
  const tmpPath = import_node_path5.default.join(dir, `.${conversationId}.${process.pid}.${Date.now()}.tmp`);
  const fd = import_node_fs7.default.openSync(tmpPath, "wx", 384);
  try {
    try {
      import_node_fs7.default.writeFileSync(fd, `${clean}
`, "utf8");
    } finally {
      import_node_fs7.default.closeSync(fd);
    }
    import_node_fs7.default.renameSync(tmpPath, filePath);
  } catch (error) {
    import_node_fs7.default.rmSync(tmpPath, { force: true });
    throw error;
  }
  return clean;
}
function clearCustomTitle(conversationId, dir) {
  try {
    import_node_fs7.default.unlinkSync(titlePath(conversationId, dir));
    return true;
  } catch (error) {
    if (isMissing(error)) return false;
    throw error;
  }
}
function listCustomTitles(dir) {
  const titles = [];
  const errors = [];
  let names;
  try {
    names = import_node_fs7.default.readdirSync(dir);
  } catch (error) {
    if (isMissing(error)) return { titles, errors };
    throw error;
  }
  const ids = names.filter((name) => name.endsWith(titleExt)).map((name) => name.slice(0, -titleExt.length));
  for (const id of ids.sort()) {
    if (!titleConversationId.test(id)) continue;
    try {
      const title2 = readCustomTitle(id, dir);
      if (title2 !== "") titles.push([id, title2]);
    } catch (error) {
      errors.push([id, error]);
    }
  }
  return { titles, errors };
}
function resolveTitle(input) {
  const envText = sanitizeTitleText(input.envTitle);
  if (envText !== "") return envText;
  const customText = sanitizeTitleText(input.customTitle);
  if (customText !== "") return customText;
  const title2 = sanitizeTitleText(input.conversationTitle);
  const prompt = sanitizeTitleText(input.firstPrompt);
  const source = input.source ?? "title";
  if (source === "first_prompt") {
    return prompt || title2;
  }
  if (source === "auto") {
    return title2 || prompt;
  }
  if (source === "both") {
    if (title2 !== "" && prompt !== "" && title2 !== prompt) {
      return `${title2} \xB7 ${prompt}`;
    }
    return title2 || prompt;
  }
  return title2;
}

// src/statusline.ts
var import_node_path6 = __toESM(require("node:path"));
var colorReset = "\x1B[0m";
var colorBlue = "\x1B[34m";
var colorGreen = "\x1B[32m";
var colorYellow = "\x1B[33m";
var colorCyan = "\x1B[36m";
var colorMagenta = "\x1B[35m";
var colorRed = "\x1B[31m";
var colorOrange = "\x1B[38;5;208m";
var colorMuted = "\x1B[90m";
var colorTitleHighlight = "\x1B[1;97m";
var effortLabels = /* @__PURE__ */ new Map([["low", "Low"], ["medium", "Med"], ["high", "High"], ["xhigh", "XHigh"], ["max", "Max"]]);
var effortSuffix = /(?:^|[\s_-])(?:low|med(?:ium)?|(?:extra[ -]?)?high|x[ -]?high|max|extra)$/i;
function normalizeModelName(display) {
  let short = display.split("Gemini").join("");
  short = short.split("Claude").join("");
  short = short.split("Thinking").join("");
  short = short.split("Orchestrator").join("Orch");
  short = short.split("(").join("");
  short = short.split(")").join("");
  short = short.split("Medium").join("Med");
  return short.trim().split(/\s+/).filter(Boolean).join(" ");
}
function shortModelName(display, effort) {
  let short = normalizeModelName(display);
  const suffix = short !== "" && effort !== void 0 && !effortSuffix.test(short) ? effortLabels.get(effort) : void 0;
  const nameWidth = suffix === void 0 ? 18 : 17 - suffix.length;
  if (visibleLen(short) > nameWidth) {
    short = `${truncateColumns(short, nameWidth - 3)}...`;
  }
  return suffix === void 0 ? short : `${short} ${suffix}`;
}
function modelFamily(raw) {
  const none = { key: "", label: "" };
  if (typeof raw !== "string" || /[\x00-\x1f\x7f]/.test(raw)) return none;
  const name = raw.trim().replace(/^gemini-api:\/\/[^\s?#]*?\/models\//i, "");
  if (!/^[A-Za-z0-9][A-Za-z0-9 ._()-]{0,63}$/.test(name)) return none;
  const dotted = name.replace(/(\d)-(?=\d)/g, "$1.");
  const titled = normalizeModelName(title(dotted.replace(/[-_()]/g, " "))).replace(effortSuffix, "").trim();
  if (titled === "") return none;
  if (!/[\sA-Z]/.test(name)) return { key: titled.toLowerCase(), label: titled };
  const label = dotted.replace(/[()]/g, " ").split(/\s+/).filter((w) => w !== "" && !/^(?:gemini|claude|thinking)$/i.test(w)).join(" ").replace(effortSuffix, "").trim();
  return { key: titled.toLowerCase(), label: label === "" ? titled : label };
}
function isOrchestrator(model) {
  const name = [model?.display_name, model?.id].find((n) => typeof n === "string" && n !== "");
  return typeof name === "string" && /orchestrator/i.test(name);
}
function orchestratorRoles(payload, opts) {
  const none = { key: "", label: "" };
  const planner = isOrchestrator(payload.model) ? modelFamily(opts.orchestrator?.planner) : none;
  const executor = planner.key !== "" ? modelFamily(opts.orchestrator?.executor) : none;
  const bare = (label) => label.replace(/^\d[\d.]*\s+/, "");
  const sameFamily = (a, b) => {
    const left = bare(a), right = bare(b);
    return a === b || left === right && (a === left || b === right);
  };
  if (executor.key === "" || sameFamily(planner.key, executor.key)) return { badge: "", role: "" };
  const collide = bare(planner.label).toLowerCase() === bare(executor.label).toLowerCase();
  const short = (label) => (collide ? label : bare(label)).replace(/(^|\s)hydrogen$/i, "$1Hydro");
  const answered = modelFamily(opts.tokenMetrics?.model).key;
  const plan = sameFamily(answered, planner.key);
  const exec = sameFamily(answered, executor.key);
  const role = plan === exec ? "" : plan ? "Plan" : "Exec";
  return { badge: `Orch (${short(planner.label)}/${short(executor.label)})`, role };
}
function formatCost(usd) {
  if (!Number.isFinite(usd) || usd <= 0) {
    return "$0.00";
  }
  if (usd >= 0.01) {
    return `$${usd.toFixed(2)}`;
  }
  if (usd >= 1e-3) {
    return `$${usd.toFixed(3)}`;
  }
  return "<$0.001";
}
var titleColumns = 24;
function renderTitle(raw, config, maxColsOverride) {
  if (!config.showTitle || typeof raw !== "string") return "";
  const text = sanitizeTitleText(raw);
  if (visibleLen(text) === 0) return "";
  const highPriority = config.titlePriority === "high";
  const prefix = highPriority ? withIcon(config, "\uF075 ", "") : "";
  const prefixLen = visibleLen(prefix);
  const maxCols = maxColsOverride ?? config.titleMaxColumns ?? titleColumns;
  const limit = Math.max(2, maxCols - prefixLen);
  const clipped = visibleLen(text) > limit ? `${truncateColumns(text, Math.max(1, limit - 1))}\u2026` : text;
  return colorize(prefix + clipped, highPriority ? colorTitleHighlight : colorMuted, config.color);
}
function fitTitleWithParts(baseParts, rawTitle, config, width, trailingParts, minCols) {
  const natural = visibleLen(renderTitle(rawTitle, config));
  if (natural === 0) return "";
  const nonEmptyBase = baseParts.filter(Boolean);
  const nonEmptyTrailing = trailingParts.filter(Boolean);
  const withoutTitle = joinHeader(...nonEmptyBase, ...nonEmptyTrailing);
  const sepLen = withoutTitle ? 3 : 0;
  const avail = width - visibleLen(withoutTitle) - sepLen;
  if (avail < Math.min(minCols, natural)) return "";
  const cap = Math.min(config.titleMaxColumns ?? titleColumns, avail);
  const rendered = renderTitle(rawTitle, config, cap);
  if (!rendered) return "";
  const candidate = joinHeader(...nonEmptyBase, rendered, ...nonEmptyTrailing);
  return visibleLen(candidate) <= width ? candidate : "";
}
function renderCost(cost, config) {
  const usd = cost?.total_usd;
  if (!config.showCost || typeof usd !== "number" || !Number.isFinite(usd) || usd < 0) return "";
  return colorize(`${cost?.estimated === true ? "~" : ""}${formatCost(usd)}`, colorCyan, config.color);
}
function render(payload, opts) {
  const config = opts.config;
  const width = (payload.terminal_width ?? 0) <= 0 ? 80 : payload.terminal_width;
  const modelDisplay = payload.model?.display_name || payload.model?.id || "Gemini";
  const segment = (name) => renderModelSegment(name, payload.plan_tier ?? "", config) + renderMode(payload.cycle_mode, config);
  const modelSegment = segment(shortModelName(modelDisplay, payload.model?.effort));
  const { badge, role } = orchestratorRoles(payload, opts);
  const ctxPct = contextPercent(payload);
  const stateLabel = state(payload.agent_state ?? "");
  const quota = quotaInfo(opts.quota, modelDisplay, payload.quota, opts.now ?? /* @__PURE__ */ new Date());
  const rawTitle = opts.resolvedTitle !== void 0 ? opts.resolvedTitle : payload.conversation_title;
  const out = config.multiline ? renderMultiline(payload, config, width, modelSegment, ctxPct, quota, opts.gitBranch ?? "", stateLabel, opts.tokenMetrics ?? null, rawTitle, role) : renderSingleLine(payload, config, width, modelSegment, ctxPct, quota, stateLabel, opts.tokenMetrics ?? null, rawTitle);
  const id = config.showConversationId ? payload.conversation_id : void 0;
  if (!badge && !id) return out;
  let [first, ...rest] = out.split("\n");
  if (badge) {
    const compact = colorize(modelSegment, colorBlue, config.color);
    const expanded = colorize(segment(badge), colorBlue, config.color) + first.slice(compact.length);
    if (first.startsWith(compact) && visibleLen(expanded) <= width) first = expanded;
  }
  if (typeof id === "string" && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(id)) {
    const withId = (config.multiline ? joinHeader : join)(first, colorize(id, colorMuted, config.color));
    if (visibleLen(withId) <= width) first = withId;
  }
  return [first, ...rest].join("\n");
}
function renderMultiline(payload, config, width, modelSegment, ctxPct, quota, branch2, stateLabel, tokenMetrics, rawTitle, role) {
  const modelPart = colorize(modelSegment, colorBlue, config.color);
  const cwdPart = config.showCWD && payload.cwd ? colorize(withIcon(config, "\uF07C ", "") + import_node_path6.default.basename(payload.cwd), colorYellow, config.color) : "";
  const gitPart = config.showGitBranch && branch2 !== "" ? colorize(renderGitSegment(branch2, config), colorMagenta, config.color) : "";
  const line1Parts = [modelPart, cwdPart, gitPart].filter(Boolean);
  const stateText = config.showAgentState ? colorize(stateLabel, stateColor(stateLabel), config.color) : "";
  const titleText = renderTitle(rawTitle, config);
  const costText = renderCost(payload.cost, config);
  let line1 = joinHeader(...line1Parts, titleText, stateText, costText);
  if (config.titlePriority === "high" && titleText !== "") {
    if (visibleLen(line1) > width) {
      line1 = joinHeader(...line1Parts, titleText, stateText);
    }
    if (visibleLen(line1) > width) {
      const fitted = fitTitleWithParts(line1Parts, rawTitle, config, width, [stateText], 18);
      if (fitted) line1 = fitted;
    }
    if (visibleLen(line1) > width) {
      const noCwd = [modelPart, gitPart].filter(Boolean);
      const fullNoCwd = joinHeader(...noCwd, titleText, stateText);
      line1 = visibleLen(fullNoCwd) <= width ? fullNoCwd : fitTitleWithParts(noCwd, rawTitle, config, width, [stateText], 12) || line1;
    }
    if (visibleLen(line1) > width) {
      const fitted = fitTitleWithParts([modelPart], rawTitle, config, width, [stateText], 12);
      if (fitted) line1 = fitted;
    }
    if (visibleLen(line1) > width) {
      const fitted = fitTitleWithParts([modelPart], rawTitle, config, width, [], 12);
      if (fitted) line1 = fitted;
    }
    if (visibleLen(line1) > width) {
      line1 = joinHeader(modelPart, stateText);
    }
    if (visibleLen(line1) > width) {
      line1 = modelPart;
    }
  } else {
    line1Parts.push(stateText);
    if (visibleLen(line1) > width) {
      line1 = joinHeader(...line1Parts, costText);
    }
    if (visibleLen(line1) > width) {
      line1 = joinHeader(...line1Parts);
    }
    if (visibleLen(line1) > width) {
      line1 = joinHeader(modelPart, gitPart, stateText);
    }
    if (visibleLen(line1) > width) {
      line1 = joinHeader(modelPart, stateText);
    }
    if (visibleLen(line1) > width) {
      line1 = modelPart;
    }
  }
  line1 = fit(line1, width);
  let ctx = "Context ";
  if (config.showProgressBar) {
    ctx += `${progressBar(ctxPct, 10, config.color)} `;
  }
  ctx += contextValue(config, payload, ctxPct);
  let line2 = joinHeader(ctx, usageLabel(config, quota, true));
  if (config.wideLayout && tokenMetrics) {
    const merged = joinHeader(line2, renderTokenLine(tokenMetrics, config, Infinity, isOrchestrator(payload.model), role));
    if (visibleLen(merged) <= width) return `${line1}
${merged}`;
  }
  if (config.showQuotaLabels && visibleLen(line2) > width) {
    line2 = joinHeader(ctx, usageLabel(config, quota, true, false));
  }
  if (visibleLen(line2) > width) {
    const usageNoBar = usageLabel(config, quota, false);
    const usageNoBarNoLabels = config.showQuotaLabels ? usageLabel(config, quota, false, false) : usageNoBar;
    line2 = joinHeader(`Context ${contextValue(config, payload, ctxPct)}`, usageNoBar);
    if (config.showQuotaLabels && visibleLen(line2) > width) {
      line2 = joinHeader(`Context ${contextValue(config, payload, ctxPct)}`, usageNoBarNoLabels);
    }
    if (visibleLen(line2) > width) {
      line2 = joinHeader(`Context ${formatInt(ctxPct)}%`, usageNoBar);
    }
    if (config.showQuotaLabels && visibleLen(line2) > width) {
      line2 = joinHeader(`Context ${formatInt(ctxPct)}%`, usageNoBarNoLabels);
    }
  }
  if (visibleLen(line2) > width) {
    let coreUsage = "";
    if (quota.selected) {
      coreUsage = `Use ${usageValue(config, quota.selected)}`;
    }
    line2 = join(`Ctx ${formatInt(ctxPct)}%`, coreUsage);
  }
  if (visibleLen(line2) > width) {
    line2 = `${formatInt(ctxPct)}%`;
  }
  line2 = fit(line2, width);
  const line3 = renderTokenLine(tokenMetrics, config, width, isOrchestrator(payload.model), role);
  return line3 !== "" ? `${line1}
${line2}
${line3}` : `${line1}
${line2}`;
}
function renderSingleLine(payload, config, width, modelSegment, ctxPct, quota, stateLabel, tokenMetrics, rawTitle) {
  const coloredBadge = colorize(modelSegment, colorBlue, config.color);
  const ctx = `Ctx ${contextValue(config, payload, ctxPct)}`;
  let tokens = tokenDetail(payload);
  if (tokens !== "" && config.contextValue === "percent") {
    tokens = colorize(tokens, colorMuted, config.color);
  } else {
    tokens = "";
  }
  const usage2 = colorize(usageLabel(config, quota, false, false), colorMuted, config.color);
  const fitUsage = (parts) => {
    const line = join(...parts);
    if (visibleLen(line) > width) return null;
    if (!config.showQuotaLabels || !usage2) return line;
    const index = parts.indexOf(usage2);
    if (index < 0) return line;
    parts[index] = colorize(usageLabel(config, quota, false), colorMuted, config.color);
    const labeled = join(...parts);
    return visibleLen(labeled) <= width ? labeled : line;
  };
  const stateText = config.showAgentState ? colorize(stateLabel, stateColor(stateLabel), config.color) : "";
  const costText = renderCost(payload.cost, config);
  const titleText = renderTitle(rawTitle, config);
  const { single: tokText, speed: speedText } = tokenParts(tokenMetrics, config);
  let bar = "";
  if (config.showProgressBar) {
    bar = progressBar(ctxPct, 10, config.color);
  }
  if (config.titlePriority === "high" && titleText !== "") {
    const natural = visibleLen(titleText);
    const high = [
      [natural, [coloredBadge, ctx, tokens, bar, usage2, tokText, speedText], [stateText, costText]],
      [18, [coloredBadge, ctx, tokens, bar, usage2, tokText, speedText], [stateText]],
      [18, [coloredBadge, ctx, tokens, bar, usage2, tokText], [stateText]],
      [18, [coloredBadge, ctx, tokens, bar, usage2], [stateText]],
      [18, [coloredBadge, ctx, bar, usage2], [stateText]],
      [12, [coloredBadge, ctx, usage2], [stateText]]
    ];
    for (const [minCols, before, after] of high) {
      const avail = width - visibleLen(join(...before, ...after)) - 2;
      if (avail < Math.min(minCols, natural)) continue;
      const line = fitUsage([...before, renderTitle(rawTitle, config, Math.min(config.titleMaxColumns, avail)), ...after]);
      if (line !== null) return line;
    }
  }
  const levels = [
    [coloredBadge, ctx, tokens, bar, usage2, tokText, speedText, config.titlePriority === "high" ? "" : titleText, stateText, costText],
    [coloredBadge, ctx, tokens, bar, usage2, tokText, speedText, stateText, costText],
    [coloredBadge, ctx, tokens, bar, usage2, tokText, stateText, costText],
    [coloredBadge, ctx, tokens, bar, usage2, stateText, costText],
    [coloredBadge, ctx, tokens, bar, usage2, stateText],
    [coloredBadge, ctx, bar, usage2, stateText],
    [coloredBadge, ctx, usage2, stateText],
    [coloredBadge, ctx, stateText],
    [ctx, stateText],
    [`${formatInt(ctxPct)}%`, stateLabel]
  ];
  for (const parts of levels) {
    const line = fitUsage(parts);
    if (line !== null) return line;
  }
  return fit(`${formatInt(ctxPct)}% ${stateLabel}`, width);
}
function tokenParts(metrics, config) {
  let full = "", short = "", bare = "", single = "";
  const pos = (n) => typeof n === "number" && Number.isFinite(n) && n > 0 ? n : 0;
  if (config.showTokens && metrics) {
    const inp = pos(metrics.inputTokens), out = pos(metrics.outputTokens), ratio = metrics.cacheHitRatio;
    if (inp + out > 0) {
      bare = `Tokens ${formatTokens(inp + out)}`;
      const pct = typeof ratio === "number" && Number.isFinite(ratio) ? clampInt(Math.trunc(ratio * 100 + 0.5)) : null;
      const paint = (text) => pct === null ? "" : ` ${colorize(`(${formatInt(pct)}% ${text})`, hitColor(pct), config.color)}`;
      full = `${bare} [in ${formatTokens(inp)}${paint("cached")} \xB7 out ${formatTokens(out)}]`;
      short = `${bare}${paint("hit")}`;
      single = colorize(pct === null ? bare : `${bare} (${formatInt(pct)}% hit)`, colorMuted, config.color);
    }
  }
  const ttftVal = config.showTokenSpeed ? pos(metrics?.ttftSeconds) : 0;
  const tpsVal = config.showTokenSpeed ? pos(metrics?.tokensPerSecond) : 0;
  const ttft = ttftVal > 0 ? colorize(`TTFT ${ttftVal.toFixed(1)}s`, colorMuted, config.color) : "";
  const speed = tpsVal > 0 ? colorize(`${tpsVal >= 10 ? Math.round(tpsVal) : tpsVal.toFixed(1)} tok/s`, colorCyan, config.color) : "";
  return { full, short, bare, single, ttft, speed };
}
function hitColor(pct) {
  return pct >= 70 ? colorGreen : pct >= 30 ? colorYellow : colorMuted;
}
function renderTokenLine(metrics, config, width, orchestrator, role) {
  const { full, short, bare, ttft, speed } = tokenParts(metrics, config);
  const line = joinHeader(full, ttft, speed);
  const name = line !== "" && config.showModel && metrics?.model && orchestrator ? shortModelName(metrics.model) : "";
  const roleLabel = role !== "" && name !== "" ? colorize(`\u21B3 ${role} \xB7 ${name}`, colorBlue, config.color) : "";
  const roleOnly = roleLabel && colorize(`\u21B3 ${role}`, colorBlue, config.color);
  const candidates = [
    roleLabel && joinHeader(roleLabel, line),
    roleOnly && joinHeader(roleOnly, line),
    joinHeader(colorize(name, colorBlue, config.color), line),
    line,
    joinHeader(short, ttft, speed),
    joinHeader(short, speed),
    short,
    bare || joinHeader(ttft, speed),
    speed
  ].filter(Boolean);
  for (const candidate of candidates) if (visibleLen(candidate) <= width) return candidate;
  return candidates.length > 0 ? fit(candidates[candidates.length - 1], width) : "";
}
function renderModelSegment(shortModel, rawPlan, config) {
  const trimmed = rawPlan.trim();
  const knownTier = trimmed.match(/^(?:Google AI\s+)?(Pro|Ultra|Free)$/i);
  const plan = knownTier ? title(knownTier[1]) : "Plan ?";
  if (config.showModel && shortModel !== "") {
    return `${withIcon(config, "\uEE9C ", "")}${shortModel} | ${renderPlan(plan, config)}`;
  }
  if (plan === "Pro") {
    return `${withIcon(config, "\uEE9C ", "")}${renderPlan(plan, config)} Tier`;
  }
  return `${withIcon(config, "\uEE9C ", "")}${plan}`;
}
var modeLabels = /* @__PURE__ */ new Map([
  ["plan", ["Plan", colorCyan]],
  ["accept-edits", ["Accept Edits", colorYellow]],
  ["auto", ["Auto", colorOrange]]
]);
function renderMode(raw, config) {
  if (!config.showMode || typeof raw !== "string") return "";
  const mode = raw.toLowerCase();
  if (mode === "" || mode === "default") return "";
  const known = modeLabels.get(mode);
  if (known) return ` | ${colorize(known[0], known[1], config.color)}`;
  if (!/^[a-z][a-z0-9-]{0,23}$/.test(mode)) return "";
  const label = mode.split("-").filter(Boolean).map(title).join(" ");
  return ` | ${colorize(label, colorYellow, config.color)}`;
}
function renderPlan(plan, config) {
  if (plan === "Pro") {
    return `${withIcon(config, "\uF0A3 ", "")}Pro`;
  }
  return plan;
}
function renderGitSegment(branch2, config) {
  if (branch2 === "git") {
    return `${withIcon(config, "\uE725 ", "")}git`;
  }
  return `${withIcon(config, "\uE725 ", "")}${branch2}`;
}
function resetSuffix(config, reset) {
  return ` ${withIcon(config, "\u21BB ", "")}Reset ${reset}`;
}
function inlineResetSuffix(config, reset) {
  if (reset === "") {
    return "";
  }
  return ` (${withIcon(config, "\u21BB ", "")}${reset})`;
}
function withIcon(config, icon, fallback) {
  return config.showIcons ? icon : fallback;
}
function quotaInfo(cache, modelDisplay, officialQuota, now) {
  const cachedBuckets = liveCachedBuckets(cache, now);
  if (cachedBuckets !== null) {
    const merged = mergeQuotaBuckets(officialQuota ?? {}, cachedBuckets, now, cache?.timestamp);
    const plan = officialQuota && geminiPlanKeys.some((key) => Object.prototype.hasOwnProperty.call(officialQuota, key)) ? officialQuota : merged;
    const mergedInfo = officialQuotaInfo(merged, modelDisplay, now, plan);
    if (mergedInfo !== null) {
      return mergedInfo;
    }
  }
  const cacheInfo = cacheQuotaInfo(cache, modelDisplay, now);
  const official = officialQuotaInfo(officialQuota, modelDisplay, now);
  if (official !== null) {
    const blocksLegacy5h = officialQuota && officialQuotaKeys(modelDisplay, officialQuota).some(({ key, label }) => label === "5h" && officialQuota[key]?.disabled === true);
    if (official.selected && cacheInfo?.selected && !blocksLegacy5h && cacheIsFresh(cache, now)) {
      return mergeFreshCacheQuota(official, cacheInfo);
    }
    return official;
  }
  if (cacheInfo !== null) {
    return cacheInfo;
  }
  return noQuota();
}
function cacheQuotaInfo(cache, modelDisplay, now) {
  const [quota, ok] = matchModel(cache, modelDisplay);
  if (!ok || quota === null) {
    return null;
  }
  const deadline = typeof quota.resetTime === "string" ? Date.parse(quota.resetTime) : NaN;
  if (!(deadline > now.getTime() || isUnsetResetTime(deadline) && quota.remainingFraction === 1)) return null;
  const usagePct = usagePercent(quota);
  const reset = usagePct > 0 ? formatResetClock(quota.resetTime) : "";
  return quotaDisplay([{ label: "", usagePct, reset }]);
}
var windowResetDriftMs = 60 * 1e3;
function liveCachedBuckets(cache, now) {
  if (!cache?.quota || typeof cache.quota !== "object") {
    return null;
  }
  const live = {};
  for (const [key, bucket] of Object.entries(cache.quota)) {
    if (!bucket) continue;
    if (bucket.disabled === true) {
      if (cacheIsFresh(cache, now)) live[key] = { disabled: true };
      continue;
    }
    const remaining = bucket.remaining_fraction;
    const amount = bucket.remaining_amount;
    const reset = typeof bucket.reset_time === "string" ? Date.parse(bucket.reset_time) : Number.NaN;
    const fractionValid = typeof remaining === "number" && Number.isFinite(remaining) && remaining >= 0 && remaining <= 1;
    if (!fractionValid && !validQuotaAmount(amount)) continue;
    if (!Number.isFinite(reset)) continue;
    const reading = { ...fractionValid ? { remaining_fraction: remaining } : { remaining_amount: amount }, reset_time: bucket.reset_time };
    if (isUnsetResetTime(reset)) {
      if (remaining === 1 || !fractionValid && cacheIsFresh(cache, now)) {
        live[key] = reading;
      }
      continue;
    }
    if (reset <= now.getTime()) {
      continue;
    }
    live[key] = { ...reading, reset_in_seconds: Math.trunc((reset - now.getTime()) / 1e3) };
  }
  return Object.keys(live).length > 0 ? live : null;
}
function mergeQuotaBuckets(official, cached, now, cacheTimestamp) {
  const merged = { ...official };
  for (const [key, fromCache] of Object.entries(cached)) {
    const fromPayload = Object.prototype.hasOwnProperty.call(official, key) ? official[key] : void 0;
    if (fromPayload && (fromPayload.disabled === true || fromCache.disabled === true)) {
      continue;
    }
    const payloadAmount = absoluteReading(fromPayload);
    const cacheAmount = absoluteReading(fromCache);
    if (!fromPayload || !Number.isFinite(fromPayload.remaining_fraction) && payloadAmount === void 0) {
      merged[key] = fromCache;
      continue;
    }
    const percentages = payloadAmount === void 0 && cacheAmount === void 0;
    const payloadRemaining = payloadAmount ?? fromPayload.remaining_fraction ?? 1;
    const cacheRemaining = cacheAmount ?? fromCache.remaining_fraction ?? 1;
    const payloadReset = typeof fromPayload.reset_time === "string" ? Date.parse(fromPayload.reset_time) : Number.NaN;
    const cacheReset = typeof fromCache.reset_time === "string" ? Date.parse(fromCache.reset_time) : Number.NaN;
    const payloadUnset = isUnsetResetTime(payloadReset);
    const payloadHasLiveSeconds = Number.isFinite(fromPayload.reset_in_seconds) && (fromPayload.reset_in_seconds ?? 0) > 0;
    const payloadHasReset = Number.isFinite(payloadReset) && payloadReset > 0;
    const cacheHasReset = Number.isFinite(cacheReset) && cacheReset > 0;
    if (percentages && payloadRemaining < 1 && payloadUnset && !payloadHasLiveSeconds) {
      if (cacheHasReset) {
        merged[key] = fromCache;
      }
      continue;
    }
    const payloadEnded = payloadHasReset && payloadReset <= now.getTime();
    if (payloadEnded) {
      if (cacheHasReset) {
        merged[key] = fromCache;
      } else if (typeof cacheTimestamp === "string") {
        const cacheTimeMs = Date.parse(cacheTimestamp);
        if (Number.isFinite(cacheTimeMs) && cacheTimeMs >= payloadReset && cacheTimeMs <= now.getTime()) {
          merged[key] = fromCache;
        }
      }
      continue;
    }
    if (payloadAmount === void 0 !== (cacheAmount === void 0)) {
      continue;
    }
    if (!percentages && !cacheHasReset && (payloadHasReset || payloadHasLiveSeconds)) {
      continue;
    }
    const compareResets = !percentages || payloadRemaining < 1 && cacheRemaining < 1;
    if (compareResets && payloadHasReset && cacheHasReset && Math.abs(payloadReset - cacheReset) > windowResetDriftMs) {
      continue;
    }
    if (cacheRemaining <= payloadRemaining) {
      merged[key] = fromCache;
    }
  }
  return merged;
}
function absoluteReading(bucket) {
  return bucket && !Number.isFinite(bucket.remaining_fraction) && validQuotaAmount(bucket.remaining_amount) ? bucket.remaining_amount : void 0;
}
function cacheIsFresh(cache, now) {
  if (typeof cache?.timestamp !== "string") {
    return false;
  }
  const cacheTime = new Date(cache.timestamp);
  if (Number.isNaN(cacheTime.getTime())) {
    return false;
  }
  const age = now.getTime() - cacheTime.getTime();
  return age >= 0 && age <= 5 * 60 * 1e3;
}
function officialQuotaInfo(officialQuota, modelDisplay, now, plan = officialQuota) {
  if (!officialQuota) {
    return null;
  }
  const keys = officialQuotaKeys(modelDisplay, plan ?? officialQuota);
  const buckets = [];
  let sawKnownBucket = false;
  for (const { key, label } of keys) {
    if (!Object.prototype.hasOwnProperty.call(officialQuota, key)) {
      continue;
    }
    sawKnownBucket = true;
    const bucket = officialQuota[key];
    if (!bucket || bucket.disabled === true) continue;
    const deadline = typeof bucket.reset_time === "string" ? Date.parse(bucket.reset_time) : NaN;
    if (deadline > 0 && deadline <= now.getTime()) continue;
    if (Number.isFinite(bucket.remaining_fraction)) {
      const usagePct = usagePercent({
        remainingFraction: bucket.remaining_fraction ?? 1,
        resetTime: bucket.reset_time ?? ""
      });
      const reset = usagePct > 0 ? formatOfficialReset(bucket) : "";
      buckets.push({ label, usagePct, reset });
    } else if (validQuotaAmount(bucket.remaining_amount)) {
      buckets.push({ label, remainingAmount: bucket.remaining_amount, reset: formatOfficialReset(bucket) });
    }
  }
  if (buckets.length === 0) {
    return sawKnownBucket ? noQuota() : null;
  }
  return quotaDisplay(buckets);
}
function mergeFreshCacheQuota(official, cache) {
  const cacheWindow = cache.selected;
  const cachedPercent = cacheWindow?.usagePct;
  if (cacheWindow === null || cachedPercent === void 0) {
    return official;
  }
  const windows = official.windows.map((window) => {
    if (window.label !== "5h" || window.usagePct === void 0) {
      return window;
    }
    if (cachedPercent <= window.usagePct) {
      return window;
    }
    return { label: window.label, usagePct: cachedPercent, reset: cacheWindow.reset };
  });
  const hasFiveHourWindow = windows.some((window) => window.label === "5h");
  if (!hasFiveHourWindow && official.selected?.usagePct !== void 0 && cachedPercent > official.selected.usagePct) {
    return cache;
  }
  return quotaDisplay(windows);
}
function quotaDisplay(windows) {
  const used = (window) => window.remainingAmount === 0 ? 100 : window.usagePct ?? -1;
  let selected = windows[0] ?? null;
  for (const window of windows.slice(1)) {
    if (used(window) > used(selected)) {
      selected = window;
    }
  }
  return { selected, windows };
}
function noQuota() {
  return { selected: null, windows: [] };
}
var argonWeeklyKey = "gemini-argon-wtu-weekly";
var geminiPlanKeys = ["gemini-5h", "gemini-weekly", argonWeeklyKey];
function officialQuotaKeys(modelDisplay, quota) {
  const normalized = modelDisplay.toLowerCase();
  if (normalized.includes("claude") || normalized.includes("gpt") || normalized.includes("oss")) {
    return [{ key: "3p-5h", label: "5h" }, { key: "3p-weekly", label: "W" }];
  }
  if (normalized.includes("argon") && !normalized.includes("orchestrator") && Object.prototype.hasOwnProperty.call(quota, argonWeeklyKey)) {
    return [{ key: argonWeeklyKey, label: "W" }];
  }
  return [{ key: "gemini-5h", label: "5h" }, { key: "gemini-weekly", label: "W" }];
}
function formatResetClock(reset) {
  if (typeof reset !== "string" || reset === "") {
    return "";
  }
  const target = new Date(reset.replace("Z", "+00:00"));
  if (Number.isNaN(target.getTime()) || target.getTime() <= 0) {
    return "";
  }
  return `${pad2(target.getHours())}:${pad2(target.getMinutes())}`;
}
function formatOfficialReset(bucket) {
  if (Number.isFinite(bucket.reset_in_seconds) && (bucket.reset_in_seconds ?? 0) > 0) {
    return formatResetDuration(bucket.reset_in_seconds ?? 0);
  }
  return formatResetClock(bucket.reset_time ?? "");
}
function formatResetDuration(seconds) {
  let totalMinutes = Math.max(0, Math.trunc(seconds / 60));
  const days = Math.trunc(totalMinutes / (24 * 60));
  totalMinutes -= days * 24 * 60;
  const hours = Math.trunc(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) {
    return `${formatInt(days)}d ${formatInt(hours)}h`;
  }
  if (hours > 0) {
    return `${formatInt(hours)}h ${formatInt(minutes)}m`;
  }
  return `${formatInt(minutes)}m`;
}
function contextValue(config, payload, pct) {
  const tokens = tokenDetail(payload);
  switch (config.contextValue) {
    case "tokens":
      if (tokens !== "") {
        return tokens.replace(/^\(/, "").replace(/\)$/, "");
      }
      break;
    case "both":
      if (tokens !== "") {
        return `${formatInt(pct)}% ${tokens}`;
      }
      break;
  }
  return `${formatInt(pct)}%`;
}
function compactionPercent(payload) {
  const pct = payload.context_window?.used_percentage;
  return typeof pct === "number" && pct >= 0 && pct <= 100 && cliAtLeast(payload.version, 1, 5, 30) ? Math.round(pct) : void 0;
}
function contextPercent(payload) {
  const effective = compactionPercent(payload);
  if (effective !== void 0) return effective;
  const ctx = payload.context_window;
  const inputTokens = ctx?.total_input_tokens ?? 0;
  const windowSize = ctx?.context_window_size ?? 0;
  if (Number.isFinite(inputTokens) && Number.isFinite(windowSize) && inputTokens > 0 && windowSize > 0) {
    return clampInt(Math.trunc(inputTokens / windowSize * 100 + 0.5));
  }
  const upstream = ctx?.used_percentage ?? 0;
  if (!Number.isFinite(upstream)) {
    return 0;
  }
  return clampInt(Math.trunc(upstream + 0.5));
}
function usageLabel(config, quota, withBar, withWindowLabels = config.showQuotaLabels) {
  if (quota.windows.length > 1) {
    const separator2 = withWindowLabels ? " | " : " |  ";
    return `Usage ${quota.windows.map((window2) => usageWindowLabel(config, window2, withBar, withWindowLabels)).join(separator2)}`;
  }
  const window = quota.selected;
  if (window === null) return "";
  const reset = window.reset === "" ? "" : resetSuffix(config, window.reset);
  return `Usage ${quotaWindowPrefix(window, withWindowLabels)}${quotaBar(config, window, withBar)}${usageValue(config, window)}${reset}`;
}
function usageWindowLabel(config, window, withBar, withWindowLabels) {
  return quotaWindowPrefix(window, withWindowLabels) + quotaBar(config, window, withBar, 10) + usageValue(config, window, true) + inlineResetSuffix(config, window.reset);
}
function quotaWindowPrefix(window, enabled) {
  if (!enabled || window.label === "") return "";
  const label = window.label === "W" ? "7d" : window.label;
  return `${label} `;
}
function quotaBar(config, window, withBar, width) {
  return withBar && config.showProgressBar && window.usagePct !== void 0 ? `${usageBar(config, window.usagePct, width)} ` : "";
}
function usageValue(config, window, inline = false) {
  if (window.remainingAmount !== void 0) return `${formatQuotaAmount(window.remainingAmount)} left`;
  if (config.usageValue === "remaining") {
    return `${formatInt(100 - window.usagePct)}%${inline ? "" : " left"}`;
  }
  return `${formatInt(window.usagePct)}%`;
}
function usageBar(config, usagePct, width = 8) {
  const fillPct = config.usageValue === "remaining" ? 100 - usagePct : usagePct;
  return progressBarWithColor(fillPct, usagePct, width, config.color);
}
function tokenDetail(payload) {
  const ctx = payload.context_window;
  const total = ctx?.total_input_tokens;
  const windowSize = ctx?.context_window_size ?? 0;
  if (typeof total !== "number" || total <= 0 || windowSize <= 0) {
    return "";
  }
  const suffix = compactionPercent(payload) === void 0 ? "" : " raw";
  return `(${formatTokens(total)}/${formatTokens(windowSize)}${suffix})`;
}
function formatTokens(n) {
  if (n >= 999500) {
    if (n % 1e6 === 0) {
      return `${formatInt(n / 1e6)}M`;
    }
    return `${Number((n / 1e6).toFixed(1))}M`;
  }
  if (n >= 1e3) {
    return `${formatInt((n + 500) / 1e3)}k`;
  }
  return formatInt(n);
}
function progressBar(pct, width, color) {
  return progressBarWithColor(pct, pct, width, color);
}
function progressBarWithColor(fillPct, colorPct, width, color) {
  fillPct = clampInt(fillPct);
  colorPct = clampInt(colorPct);
  let filled = Math.trunc(fillPct / 100 * width + 0.5);
  if (filled < 0) filled = 0;
  if (filled > width) filled = width;
  const bar = `${"\u2588".repeat(filled)}${"\u2591".repeat(width - filled)}`;
  if (!color) {
    return bar;
  }
  return colorize(bar, percentageColor(colorPct), true);
}
function percentageColor(pct) {
  if (pct >= 90) return colorRed;
  if (pct >= 75) return colorOrange;
  if (pct >= 50) return colorYellow;
  return colorGreen;
}
function state(raw) {
  const text = typeof raw === "string" ? raw : "";
  switch (text.toLowerCase()) {
    case "":
    case "idle":
      return "Idle";
    case "thinking":
      return "Thinking";
    case "working":
      return "Working";
    case "tool_use":
      return "Tool";
    case "reviewing":
      return "Reviewing";
    case "initializing":
      return "Initializing";
    case "authenticating":
      return "Auth";
    case "error":
      return "Error";
    default:
      return title(text.replace(/_/g, " "));
  }
}
function stateColor(label) {
  switch (label) {
    case "Idle":
      return colorGreen;
    case "Thinking":
    case "Working":
    case "Tool":
    case "Reviewing":
      return colorYellow;
    case "Error":
      return colorRed;
    case "Auth":
    case "Initializing":
      return colorCyan;
    default:
      return colorCyan;
  }
}
function colorize(input, colorCode, enabled) {
  if (!enabled || input === "") {
    return input;
  }
  return `${colorCode}${input}${colorReset}`;
}
function join(...parts) {
  return parts.filter((part) => part !== "").join("  ");
}
function joinHeader(...parts) {
  return parts.filter((part) => part !== "").join(" \u2502 ");
}
function fit(input, width) {
  if (width <= 0 || visibleLen(input) <= width) {
    return input;
  }
  return truncateColumns(input, width);
}
function clampInt(n) {
  if (n < 0) return 0;
  if (n > 100) return 100;
  return n;
}
function formatInt(n) {
  return Math.trunc(n).toString(10);
}
function pad2(n) {
  if (n < 10) {
    return `0${formatInt(n)}`;
  }
  return formatInt(n);
}
function title(raw) {
  const fields = raw.trim().split(/\s+/).filter(Boolean);
  for (let i = 0; i < fields.length; i++) {
    const runes = Array.from(fields[i].toLowerCase());
    if (runes.length > 0 && runes[0] >= "a" && runes[0] <= "z") {
      runes[0] = runes[0].toUpperCase();
    }
    fields[i] = runes.join("");
  }
  if (fields.length === 0) {
    return "Active";
  }
  return fields.join(" ");
}

// src/tokenMetrics.ts
var import_node_fs8 = __toESM(require("node:fs"));
var import_node_os3 = __toESM(require("node:os"));
var import_node_path7 = __toESM(require("node:path"));
var import_node_url = require("node:url");
var safeConversationId2 = /^[0-9A-Za-z_-]{1,128}$/;
var cachedSqlite;
function sqliteSupported(version2 = process.versions.node) {
  const [major, minor] = version2.split(".").map(Number);
  return major > 23 || major === 23 && minor >= 4 || major === 22 && minor >= 13;
}
function defaultLoadSqlite() {
  if (cachedSqlite !== void 0) return cachedSqlite;
  if (!sqliteSupported()) return cachedSqlite = null;
  const orig = process.emitWarning;
  process.emitWarning = ((w, ...rest) => {
    if ((typeof w === "string" ? w : w?.message ?? "").includes("SQLite")) return;
    return orig.call(process, w, ...rest);
  });
  try {
    const mod = require("node:sqlite");
    cachedSqlite = typeof mod?.DatabaseSync === "function" ? mod : null;
  } catch {
    cachedSqlite = null;
  } finally {
    process.emitWarning = orig;
  }
  return cachedSqlite;
}
function resolveConversationDbPath(id, homedir = import_node_os3.default.homedir(), conversationsDir) {
  if (typeof id !== "string" || !safeConversationId2.test(id)) return null;
  const dir = conversationsDir || (homedir ? import_node_path7.default.join(homedir, ".gemini", "antigravity-cli", "conversations") : "");
  return dir ? import_node_path7.default.join(dir, `${id}.db`) : null;
}
function collectTokenMetrics(payload, opts) {
  if (!payload || !opts.includeCounts && !opts.includeSpeed) return null;
  const dbPath = resolveConversationDbPath(payload.conversation_id, opts.homedir, opts.conversationsDir);
  if (!dbPath || !isFile(dbPath)) return null;
  let prompt = 0, reply = 0, cacheRead = 0, generated = 0;
  let last = null, decoded = false, model;
  const speeds = /* @__PURE__ */ new Map();
  try {
    const sqlite = (opts.loadSqlite ?? defaultLoadSqlite)();
    const rows = sqlite && readRows(sqlite, dbPath);
    if (!rows) return null;
    for (const row of rows) {
      const data = typeof row === "object" && row !== null ? row.data : null;
      const d = data instanceof Uint8Array ? decodeGenMetadata(data) : null;
      if (!d) continue;
      const size = d.inputTokens + d.cacheReadTokens;
      if (!Number.isSafeInteger(size)) return null;
      if (size > 0) {
        if (size < prompt / 2) generated = 0;
        generated += d.outputTokens;
        prompt = size;
        reply = d.outputTokens;
        cacheRead = d.cacheReadTokens;
        model = d.outputTokens > 0 ? d.model : void 0;
        decoded = true;
        if (d.outputTokens > 0) {
          last = d;
          const speed = decodeSpeed(d);
          if (speed !== void 0 && d.model !== void 0) speeds.set(d.model, speed);
        }
      }
    }
  } catch {
    return null;
  }
  const total = prompt + reply;
  if (!decoded || ![total, generated].every(Number.isSafeInteger)) return null;
  const outputTokens = Math.min(generated, total), inputTokens = total - outputTokens;
  let ttftSeconds, tokensPerSecond;
  if (opts.includeSpeed && last) {
    const ttft = last.ttftSeconds;
    if (ttft !== void 0 && ttft > 0 && ttft <= 600) ttftSeconds = ttft;
    tokensPerSecond = decodeSpeed(last) ?? (last.model === void 0 ? void 0 : speeds.get(last.model));
  }
  const hasCounts = opts.includeCounts && total > 0;
  if (!hasCounts && ttftSeconds === void 0 && tokensPerSecond === void 0) return null;
  return {
    inputTokens: opts.includeCounts ? inputTokens : 0,
    cacheHitRatio: hasCounts ? cacheRead / prompt : void 0,
    outputTokens: opts.includeCounts ? outputTokens : 0,
    ttftSeconds,
    tokensPerSecond,
    model
  };
}
var firstChunkSeconds = 1;
var minTimedSeconds = 0.5;
function decodeSpeed(d) {
  const gen = d.genDurationSeconds;
  if (gen === void 0 || gen < minTimedSeconds) return void 0;
  const tps = d.outputTokens / (gen + firstChunkSeconds);
  return tps > 0 && tps <= 5e3 ? tps : void 0;
}
function immutableUri(href) {
  return `${href.replace(/^file:\/\/(?=[^/])/, "file:////")}?immutable=1`;
}
function readRows(sqlite, dbPath) {
  const stamp = () => {
    const { size, mtimeNs, ino } = import_node_fs8.default.statSync(dbPath, { bigint: true });
    return [size, mtimeNs, ino].join();
  };
  const before = stamp();
  const live = isFile(`${dbPath}-wal`);
  if (live !== isFile(`${dbPath}-shm`)) return null;
  let db;
  try {
    db = new sqlite.DatabaseSync(live ? dbPath : immutableUri((0, import_node_url.pathToFileURL)(dbPath).href), { readOnly: true });
    const rows = db.prepare("SELECT data FROM gen_metadata ORDER BY idx").all();
    return live || stamp() === before ? rows : null;
  } finally {
    try {
      db?.close();
    } catch {
    }
  }
}
function decodeGenMetadata(bytes) {
  if (bytes.length === 0) return null;
  let inner = null;
  if (!scanProto(bytes, (f, w, _v, s) => {
    if (f === 1 && w === 2 && s) inner = s;
  }) || !inner) return null;
  let usage2 = null, ttft = null, gen = null, name = "";
  if (!scanProto(inner, (f, w, _v, s) => {
    if (w !== 2 || !s) return;
    if (f === 4) usage2 = s;
    else if (f === 11) ttft = s;
    else if (f === 12) gen = s;
    else if (f === 21) name = Buffer.from(s).toString("utf8");
  }) || !usage2) return null;
  let inputTokens = 0, outputTokens = 0, cacheReadTokens = 0, valid = true;
  if (!scanProto(usage2, (f, w, v) => {
    if (f !== 2 && f !== 3 && f !== 5) return;
    const n = w === 0 && v !== void 0 ? safeNonNeg(v) : null;
    if (n === null) {
      valid = false;
      return;
    }
    if (f === 2) inputTokens = n;
    else if (f === 3) outputTokens = n;
    else cacheReadTokens = n;
  }) || !valid) return null;
  return {
    inputTokens,
    outputTokens,
    cacheReadTokens,
    ttftSeconds: ttft ? decodeDuration(ttft) : void 0,
    genDurationSeconds: gen ? decodeDuration(gen) : void 0,
    // It ends up in the terminal, so only short printable ASCII is taken as a name.
    model: /^[\x20-\x7e]{1,64}$/.test(name) ? name : void 0
  };
}
function decodeDuration(bytes) {
  let seconds = 0, nanos = 0, valid = true;
  const ok = scanProto(bytes, (f, w, v) => {
    if (w !== 0 || v === void 0 || f !== 1 && f !== 2) return;
    const n = safeNonNeg(v);
    if (n === null) {
      valid = false;
      return;
    }
    if (f === 1) seconds = n;
    else nanos = n;
  });
  return ok && valid && nanos < 1e9 ? seconds + nanos / 1e9 : void 0;
}
function scanProto(bytes, onField) {
  let off = 0;
  while (off < bytes.length) {
    const key = readVarint(bytes, off);
    if (!key) return false;
    off = key.next;
    const f = Number(key.val >> 3n), w = Number(key.val & 7n);
    if (f <= 0 || !Number.isSafeInteger(f)) return false;
    if (w === 0) {
      const v = readVarint(bytes, off);
      if (!v) return false;
      off = v.next;
      onField(f, 0, v.val);
    } else if (w === 1 || w === 5) {
      const step = w === 1 ? 8 : 4;
      if (off + step > bytes.length) return false;
      off += step;
    } else if (w === 2) {
      const len = readVarint(bytes, off), size = len ? safeNonNeg(len.val) : null;
      if (!len || size === null || len.next + size > bytes.length) return false;
      off = len.next;
      onField(f, 2, void 0, bytes.subarray(off, off + size));
      off += size;
    } else return false;
  }
  return true;
}
function readVarint(bytes, off) {
  let val = 0n, shift = 0n;
  while (off < bytes.length) {
    const b = bytes[off++];
    if (shift === 63n && b > 1) return null;
    val |= BigInt(b & 127) << shift;
    if ((b & 128) === 0) return { val, next: off };
    if ((shift += 7n) > 63n) return null;
  }
  return null;
}
function isFile(p) {
  try {
    return import_node_fs8.default.statSync(p).isFile();
  } catch {
    return false;
  }
}
var safeNonNeg = (v) => v >= 0n && v <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(v) : null;

// src/doctor.ts
var iconProbe = [
  { glyph: "\uEE9C", label: "model" },
  { glyph: "\uF0A3", label: "plan" },
  { glyph: "\uE725", label: "branch" },
  { glyph: "\uF07C", label: "folder" }
];
var nerdFontPattern = /nerd[\s_-]*font|nf-[a-z]/i;
function collectDoctorReport(deps) {
  const config = resolveConfig(deps);
  const [nerdFont, nerdFontMatches] = scanNerdFont(deps);
  const statusline = readStatusline(deps);
  const suggested = config.path ?? homeConfigPath(deps);
  const [installedPluginStatus, installedPlugin] = readInstalledPlugin(deps);
  return {
    version: deps.version,
    homedir: deps.homedir,
    nodeVersion: deps.nodeVersion,
    nodeOk: nodeMajor(deps.nodeVersion) >= 18,
    ...deps.bunVersion ? { bunVersion: deps.bunVersion } : {},
    platform: deps.platform,
    statuslineCommand: statusline.command,
    statuslineEnabled: statusline.enabled,
    statuslineWired: statusline.wired,
    daemonMissing: deps.platform !== "win32" && (deps.env.AGY_HUD_DAEMON === "1" || statusline.command?.includes("AGY_HUD_DAEMON=1")) ? deps.daemonMissing?.() : void 0,
    configPath: config.path,
    suggestedConfigPath: suggested,
    userConfigPath: homeConfigPath(deps),
    configInPluginDir: config.path !== null && deps.pluginConfigPaths.includes(config.path),
    showIcons: config.value.showIcons,
    terminal: detectTerminal(deps.env),
    remoteSession: Boolean(deps.env.SSH_CONNECTION || deps.env.SSH_TTY),
    nerdFont,
    nerdFontMatches,
    installedPlugin,
    installedPluginStatus,
    // A status line owned by another tool is not ours to rewire, so the comparison only applies when
    // the command runs agy-hud at all.
    statuslineRunsInstalled: statusline.wired ? runsInstalledCopy(statusline.command, installedPlugin, deps.homedir, deps.platform) : null
  };
}
function readInstalledPlugin(deps) {
  const raw = deps.pluginList ? deps.pluginList() : null;
  if (raw === null) {
    return ["unknown", null];
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return ["unknown", null];
  }
  if (!Array.isArray(parsed)) {
    return ["unknown", null];
  }
  const entry = parsed.find((item) => item?.name === "agy-hud");
  if (entry === void 0) {
    return ["not-installed", null];
  }
  if (typeof entry.path !== "string" || entry.path === "") {
    return ["unknown", null];
  }
  return ["found", {
    version: typeof entry.version === "string" ? entry.version : "",
    path: entry.path,
    enabled: entry.enabled !== false
  }];
}
function runsInstalledCopy(command, plugin, homedir, platform) {
  if (command === null || plugin === null) {
    return null;
  }
  const windows = platform === "win32";
  const fold = windows ? (text) => text.split("\\").join("/").toLowerCase() : (text) => text;
  const home = fold(homedir).replace(/\/$/, "");
  let expanded = fold(command);
  if (home !== "") {
    expanded = expanded.replace(/(^|\s)~\//g, (_, lead) => `${lead}${home}/`);
    for (const token of windows ? ["${HOME}/", "$HOME/", "%USERPROFILE%/"] : ["${HOME}/", "$HOME/"]) {
      expanded = expanded.split(fold(token)).join(`${home}/`);
    }
  }
  const pluginPath = fold(plugin.path);
  const root = pluginPath.endsWith("/") ? pluginPath : `${pluginPath}/`;
  return ["dist/agy-hud.js", "hooks/status-line.sh", "hooks/status-line.cmd"].some((entry) => {
    const parts = expanded.split(`${root}${entry}`);
    return parts.slice(1).some((after, i) => /(?:^|["'\s])$/.test(parts[i]) && /^(?:["'\s]|$)/.test(after));
  });
}
function detectTerminal(env) {
  if (env.TERM_PROGRAM) {
    return env.TERM_PROGRAM;
  }
  if (env.WT_SESSION) {
    return "Windows Terminal";
  }
  if (env.KITTY_WINDOW_ID) {
    return "kitty";
  }
  if (env.ALACRITTY_SOCKET || env.ALACRITTY_WINDOW_ID) {
    return "Alacritty";
  }
  const term = env.TERM ?? "";
  if (term.includes("kitty")) {
    return "kitty";
  }
  if (term.includes("alacritty")) {
    return "Alacritty";
  }
  return "unknown";
}
function nodeMajor(version2) {
  const match = /^v?(\d+)\./.exec(version2);
  return match ? Number(match[1]) : -1;
}
function bunBelowRecommended(version2) {
  const match = /^(\d+)\.(\d+)\./.exec(version2);
  if (!match) return false;
  const [major, minor] = [Number(match[1]), Number(match[2])];
  return major < 1 || major === 1 && minor < 4;
}
function resolveConfig(deps) {
  for (const candidate of deps.configPaths) {
    const raw = deps.readFile(candidate);
    if (raw !== null) {
      return { path: candidate, value: parseConfig(raw) };
    }
  }
  return { path: null, value: defaultConfig() };
}
function homeConfigPath(deps) {
  if (deps.userConfigPath !== "") {
    return deps.userConfigPath;
  }
  return deps.homedir === "" ? "/.config/agy-hud/config.json" : `${deps.homedir}/.config/agy-hud/config.json`;
}
function commandPointsAtAgyHud(command, platform) {
  return (platform === "win32" ? command.toLowerCase() : command).includes("agy-hud");
}
function readStatusline(deps) {
  const sep = separator(deps.platform);
  const raw = deps.readFile([deps.homedir, ".gemini", "antigravity-cli", "settings.json"].join(sep));
  if (raw === null) {
    return { command: null, enabled: true, wired: false };
  }
  let parsed;
  try {
    parsed = JSON.parse(stripBom(raw));
  } catch {
    return { command: null, enabled: true, wired: false };
  }
  const statusLine = parsed?.statusLine;
  if (statusLine === null || typeof statusLine !== "object" || Array.isArray(statusLine)) {
    return { command: null, enabled: true, wired: false };
  }
  const entry = statusLine;
  const enabled = entry.enabled !== false;
  const command = typeof entry.command === "string" && entry.command !== "" ? entry.command : null;
  if (command === null) {
    return { command: null, enabled, wired: false };
  }
  return { command, enabled, wired: enabled && commandPointsAtAgyHud(command, deps.platform) };
}
function scanNerdFont(deps) {
  if (deps.platform === "linux") {
    const output = deps.fcList ? deps.fcList() : null;
    if (output === null) {
      return ["unknown", []];
    }
    const matches2 = output.split("\n").filter((line) => nerdFontPattern.test(line)).slice(0, 5).map(clip);
    return [matches2.length > 0 ? "found" : "not-found", matches2];
  }
  const matches = [];
  for (const dir of fontDirs(deps)) {
    for (const entry of deps.listDir(dir)) {
      if (nerdFontPattern.test(entry) && !matches.includes(entry)) {
        matches.push(clip(entry));
      }
    }
  }
  return [matches.length > 0 ? "found" : "not-found", matches.slice(0, 5)];
}
function clip(name) {
  const trimmed = name.trim();
  return trimmed.length > 30 ? trimmed.slice(0, 29) + "\u2026" : trimmed;
}
function fontDirs(deps) {
  if (deps.platform === "win32") {
    const windir = deps.env.WINDIR || "C:\\Windows";
    const localAppData = deps.env.LOCALAPPDATA || `${deps.homedir}\\AppData\\Local`;
    return [`${windir}\\Fonts`, `${localAppData}\\Microsoft\\Windows\\Fonts`];
  }
  return [`${deps.homedir}/Library/Fonts`, "/Library/Fonts", "/System/Library/Fonts"];
}
function fontSettingHint(terminal) {
  switch (terminal) {
    case "iTerm.app":
      return "iTerm2 -> Settings -> Profiles -> Text -> Font";
    case "Apple_Terminal":
      return "Terminal -> Settings -> Profiles -> Text -> Font";
    case "vscode":
      return "VS Code setting terminal.integrated.fontFamily";
    case "ghostty":
      return "font-family in ~/.config/ghostty/config";
    case "WezTerm":
      return "wezterm.font in ~/.wezterm.lua";
    case "Alacritty":
      return "font.normal.family in ~/.config/alacritty/alacritty.toml";
    case "kitty":
      return "font_family in ~/.config/kitty/kitty.conf";
    case "Hyper":
      return "config.fontFamily in ~/.hyper.js";
    case "tabby":
      return "Tabby -> Settings -> Appearance -> Font";
    case "Windows Terminal":
      return "Windows Terminal -> Settings -> Profiles -> Defaults -> Appearance -> Font face";
    default:
      return "your terminal's font setting (profile or config file)";
  }
}
function abbreviate(text, homedir, platform) {
  if (platform === "win32") {
    return abbreviateWindows(text, homedir);
  }
  if (homedir === "" || homedir === "/") {
    return text;
  }
  const prefix = (homedir.endsWith("/") ? homedir.slice(0, -1) : homedir) + "/";
  return text.split(prefix).join("~/");
}
function abbreviateWindows(text, homedir) {
  const unc = /^[\\/]{2}/.test(homedir);
  const parts = homedir.split(/[\\/]+/).filter((part) => part !== "");
  if (parts.length < (unc ? 3 : 2)) {
    return text;
  }
  const pattern = (unc ? "[\\\\/]{2}" : "") + parts.map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("[\\\\/]");
  return text.replace(new RegExp(`${pattern}([\\\\/])`, "gi"), (_, sep) => `~${sep}`);
}
function separator(platform) {
  return platform === "win32" ? "\\" : "/";
}
function hookName(platform) {
  return platform === "win32" ? "status-line.cmd" : "status-line.sh";
}
function formatDoctorReport(report) {
  const lines = [];
  const row = (label, value) => lines.push(`  ${label.padEnd(12)}${value}`);
  const rows = (label, values) => {
    row(label, values[0]);
    for (const extra of values.slice(1)) lines.push(" ".repeat(14) + extra);
  };
  const short = (filePath) => abbreviate(filePath, report.homedir, report.platform);
  const sep = separator(report.platform);
  const windows = report.platform === "win32";
  lines.push("agy-hud doctor");
  lines.push("");
  row("plugin", report.version);
  if (report.bunVersion) {
    row("bun", `${report.bunVersion}${bunBelowRecommended(report.bunVersion) ? "   1.4+ recommended" : ""}`);
  } else {
    row("node", `${report.nodeVersion}${report.nodeOk ? "" : "   too old, 18+ required"}`);
  }
  rows("statusline", statuslineLines(report, short, sep));
  if (report.daemonMissing?.length) rows("daemon", ["missing: " + report.daemonMissing.join(", ")]);
  rows("installed", installedLines(report, short));
  rows("config", [
    report.configPath ? `${short(report.configPath)} (show_icons: ${report.showIcons})` : `none found, using defaults (show_icons: ${report.showIcons})`,
    // Still the file in effect, so option A below keeps naming it; this is about the next upgrade.
    ...report.configInPluginDir ? [
      "inside the plugin directory, which `agy plugin install` replaces on",
      "Antigravity CLI 1.1.28+, deleting this file. To keep your settings,",
      `move it to ${short(report.userConfigPath)}`
    ] : []
  ]);
  row("terminal", report.terminal);
  row("session", report.remoteSession ? "remote (SSH)" : "local");
  rows("nerd font", nerdFontLines(report));
  lines.push("");
  lines.push("Icon probe. Each label below must be preceded by its own distinct glyph:");
  lines.push("");
  lines.push(`  ${iconProbe.map((icon) => `${icon.glyph} ${icon.label}`).join("    ")}`);
  lines.push("");
  lines.push("A box, [?], or blank in front of any label means the terminal font has no Nerd Font");
  lines.push("glyph for it. The HUD is working; the font cannot draw it. Two ways forward:");
  lines.push("");
  lines.push("  A. Turn icons off. Instant, always works, no font needed:");
  if (report.configPath) {
    lines.push(`       This install already has a config file, and it is the one that wins:`);
    lines.push(`         ${short(report.configPath)}`);
    lines.push('       Set "show_icons": false in it. Edit that file, do not create another one:');
    lines.push("       a config next to the bundle outranks the one under ~/.config, so a new file");
    lines.push("       there would be shadowed and nothing would change.");
  } else if (windows) {
    lines.push(`       New-Item -ItemType Directory -Force -Path "${short(dirname(report.suggestedConfigPath, report.platform))}" | Out-Null`);
    lines.push(`       Set-Content -Encoding ascii -Path "${short(report.suggestedConfigPath)}" -Value '{"show_icons": false}'`);
  } else {
    lines.push(`       mkdir -p ${short(dirname(report.suggestedConfigPath, report.platform))}`);
    lines.push(`       echo '{"show_icons": false}' > ${short(report.suggestedConfigPath)}`);
  }
  lines.push("");
  lines.push("  B. Keep icons. This takes two steps, and the second is the one that matters:");
  lines.push(windows ? "       1. Install a Nerd Font, e.g. Hack Nerd Font from https://www.nerdfonts.com" : "       1. Install a Nerd Font, e.g. brew install --cask font-hack-nerd-font");
  lines.push(`       2. Point the terminal at it: ${fontSettingHint(report.terminal)}`);
  lines.push("     Step 1 alone changes nothing on screen.");
  if (report.remoteSession) {
    lines.push("");
    lines.push("  This is an SSH session. Glyphs are drawn by the terminal on your local machine, so");
    lines.push("  a font installed on this host cannot change anything. Do both steps of option B on");
    lines.push("  the local machine, or take option A here.");
  }
  return lines.join("\n") + "\n";
}
function statuslineLines(report, short, sep) {
  if (report.statuslineCommand) {
    const displayed = short(report.statuslineCommand);
    const pointsAtAgyHud = commandPointsAtAgyHud(report.statuslineCommand, report.platform);
    if (!report.statuslineEnabled) {
      if (pointsAtAgyHud) {
        return [
          displayed,
          "disabled in settings (statusLine.enabled is false) \u2014 run /statusline enable in the CLI"
        ];
      }
      return [`${displayed}   not pointing at agy-hud (disabled)`];
    }
    return [`${displayed}${report.statuslineWired ? "" : "   not pointing at agy-hud"}`];
  }
  const state2 = report.statuslineEnabled ? "not configured" : "disabled in settings";
  return [`${state2} \u2014 run ${statuslineSetupCommand(report, "<plugin-root>", sep)} in the CLI`];
}
function statuslineSetupCommand(report, root, sep) {
  if (report.bunVersion) {
    const quote = report.platform === "win32" ? "" : '"';
    return `/statusline ${quote}<path-to-bun>${quote} --config=${quote}${root}${sep}bunfig.toml${quote} ${quote}${root}${sep}dist${sep}agy-hud.js${quote} statusline`;
  }
  return `/statusline ${root}${sep}hooks${sep}${hookName(report.platform)}`;
}
function installedLines(report, short) {
  if (report.installedPluginStatus === "unknown" || report.installedPlugin === null) {
    return report.installedPluginStatus === "not-installed" ? ["not installed as an Antigravity plugin"] : ["unknown: `agy plugin list --json` (CLI 1.3.4+) gave no usable agy-hud entry"];
  }
  const plugin = report.installedPlugin;
  const out = [`${plugin.version || "?"}, ${plugin.enabled ? "enabled" : "disabled"} \u2014 ${short(plugin.path)}`];
  if (report.statuslineRunsInstalled === false) {
    out.push("the status line runs a different copy, so upgrades installed with");
    out.push("`agy plugin install` will not reach it. Rewire it in the CLI:");
    const sep = separator(report.platform);
    const root = plugin.path.replace(report.platform === "win32" ? /[\\/]$/ : /\/$/, "");
    out.push(statuslineSetupCommand(report, report.bunVersion ? "<installed-plugin-path>" : short(root), sep));
  }
  return out;
}
function dirname(filePath, platform) {
  const cut = platform === "win32" ? Math.max(filePath.lastIndexOf("/"), filePath.lastIndexOf("\\")) : filePath.lastIndexOf("/");
  if (cut < 0) {
    return filePath;
  }
  return cut === 0 ? "/" : filePath.slice(0, cut);
}
function nerdFontLines(report) {
  const out = [];
  switch (report.nerdFont) {
    case "found":
      out.push(`found ${report.nerdFontMatches.slice(0, 2).join(", ")}`);
      out.push("(heuristic: an installed font is not necessarily the one your terminal uses)");
      break;
    case "not-found":
      out.push("none found in the system font directories \u2014 not a verdict:");
      out.push("Ghostty, WezTerm and kitty ship their own glyph fallback, so read");
      out.push("the probe below before installing anything");
      break;
    default:
      out.push("could not scan (fc-list unavailable)");
      break;
  }
  if (report.remoteSession && report.nerdFont !== "unknown") {
    out.push("scanned on this host, which is not the one drawing the glyphs");
  }
  return out;
}

// src/main.ts
var version = "0.1.25";
var sameFrameRefreshBudgetMs = 2e3;
var stdinTimeoutMs = 1e3;
var consumedQuotaRefreshMs = 15 * 1e3;
var untouchedQuotaRefreshMs = 30 * 1e3;
var maxSettingsBytes = 256 * 1024;
function readOrchestratorSettings(homeArg) {
  let fd;
  try {
    const home = homeArg ?? import_node_os4.default.homedir();
    if (!import_node_path8.default.isAbsolute(home)) return void 0;
    const file = import_node_path8.default.join(home, ".gemini", "antigravity-cli", "settings.json");
    fd = import_node_fs9.default.openSync(file, import_node_fs9.default.constants.O_RDONLY | (import_node_fs9.default.constants.O_NONBLOCK ?? 0));
    if (!import_node_fs9.default.fstatSync(fd).isFile()) return void 0;
    const buf = Buffer.allocUnsafe(maxSettingsBytes + 1);
    let size = 0;
    let n = 1;
    while (n > 0 && size < buf.length) {
      n = import_node_fs9.default.readSync(fd, buf, size, buf.length - size, null);
      size += n;
    }
    if (size > maxSettingsBytes) return void 0;
    const settings = parseJsonc(buf.toString("utf8", 0, size));
    const orchestrator = settings?.orchestrator;
    return orchestrator && typeof orchestrator === "object" ? orchestrator : void 0;
  } catch {
    return void 0;
  } finally {
    if (fd !== void 0) try {
      import_node_fs9.default.closeSync(fd);
    } catch {
    }
  }
}
function renderStatusline(input, cfg = defaultConfig(), cache = null, tokenMetrics = null, summaryDeps = {}) {
  if (input.trim() === "") {
    return "agy-hud";
  }
  let payload;
  try {
    payload = JSON.parse(input);
  } catch {
    return "agy-hud";
  }
  let branch2 = "";
  if (cfg.showGitBranch) {
    branch2 = gitBranchFromPayload(payload, summaryDeps.cwd);
    if (branch2 === "") {
      branch2 = sanitizedBranch(payload.vcs?.branch ?? "");
    }
    if (branch2 === "" && shouldUseProcessCWD(payload.cwd ?? "", summaryDeps.cwd)) {
      branch2 = branch(summaryDeps.cwd ?? ".");
    }
    if (branch2 === "") {
      branch2 = sanitizedBranch(process.env.AGY_HUD_GIT_BRANCH ?? "");
    }
  }
  let resolvedTitle;
  if (cfg.showTitle) {
    const envTitle = sanitizeTitleText(summaryDeps.envTitle ?? process.env.AGY_HUD_TITLE ?? "");
    let customTitle = "";
    if (envTitle === "" && typeof payload.conversation_id === "string") {
      try {
        customTitle = getCustomTitle(payload.conversation_id, summaryDeps.titlesDir ?? titlesDir());
      } catch {
      }
    }
    const needsFirstPrompt = envTitle === "" && customTitle === "" && cfg.titleSource !== "title" && (cfg.titleSource !== "auto" || sanitizeTitleText(payload.conversation_title) === "");
    const firstPrompt = needsFirstPrompt ? readFirstUserPrompt(payload.conversation_id, {
      homedir: summaryDeps.homedir,
      brainDir: summaryDeps.brainDir
    }) : "";
    resolvedTitle = resolveTitle({
      conversationTitle: payload.conversation_title,
      firstPrompt,
      customTitle,
      envTitle,
      source: cfg.titleSource
    });
  }
  try {
    return render(payload, {
      config: cfg,
      quota: cache,
      tokenMetrics,
      gitBranch: branch2,
      resolvedTitle,
      orchestrator: cfg.showModel && isOrchestrator(payload.model) ? readOrchestratorSettings(summaryDeps.homedir) : void 0
    });
  } catch {
    return "agy-hud";
  }
}
function configPaths() {
  const paths = [];
  const explicit = process.env.AGY_HUD_CONFIG;
  if (explicit) {
    paths.push(explicit);
  }
  paths.push(...pluginConfigPaths());
  const xdg = process.env.XDG_CONFIG_HOME;
  if (xdg) {
    paths.push(import_node_path8.default.join(xdg, "agy-hud", "config.json"));
  }
  const home = import_node_os4.default.homedir();
  if (home) {
    paths.push(import_node_path8.default.join(home, ".config", "agy-hud", "config.json"));
  }
  return paths;
}
function pluginConfigPaths() {
  const dir = import_node_path8.default.dirname(__filename);
  return [import_node_path8.default.join(dir, "config.json"), import_node_path8.default.join(dir, "..", "config.json")];
}
function userConfigPath() {
  const xdg = process.env.XDG_CONFIG_HOME;
  if (xdg) {
    return import_node_path8.default.join(xdg, "agy-hud", "config.json");
  }
  const home = import_node_os4.default.homedir();
  if (home) {
    return import_node_path8.default.join(home, ".config", "agy-hud", "config.json");
  }
  return "";
}
function quotaCacheWritePath() {
  const explicit = process.env.AGY_HUD_QUOTA_CACHE;
  if (explicit) {
    return explicit;
  }
  const xdg = process.env.XDG_CACHE_HOME;
  if (xdg && import_node_path8.default.isAbsolute(xdg)) {
    return import_node_path8.default.join(xdg, "agy-hud", "quota_cache.json");
  }
  const home = import_node_os4.default.homedir();
  if (!home) {
    return "";
  }
  return import_node_path8.default.join(home, ".cache", "agy-hud", "quota_cache.json");
}
function legacyQuotaCachePath() {
  const home = import_node_os4.default.homedir();
  if (!home) {
    return "";
  }
  return import_node_path8.default.join(home, ".gemini", "antigravity-cli", "scratch", "agy-hud", "quota_cache.json");
}
function quotaCacheReadCandidates() {
  if (process.env.AGY_HUD_QUOTA_CACHE) {
    return [quotaCacheWritePath()];
  }
  const candidates = [quotaCacheWritePath(), legacyQuotaCachePath()];
  return candidates.filter((candidate, index) => candidate !== "" && candidates.indexOf(candidate) === index);
}
function loadQuotaFromCandidates(candidates) {
  let primaryUnloadable = false;
  for (let index = 0; index < candidates.length; index += 1) {
    const candidate = candidates[index];
    const [cache, ok] = load(candidate);
    if (ok) {
      return [cache, true, primaryUnloadable];
    }
    if (index === 0 && import_node_fs9.default.existsSync(candidate)) {
      primaryUnloadable = true;
    }
  }
  return [null, false, primaryUnloadable];
}
function gitBranchFromPayload(payload, cwd) {
  const paths = [
    payload.workspace?.current_dir ?? "",
    payload.cwd ?? "",
    payload.vcs?.root ?? "",
    payload.workspace?.project_dir ?? ""
  ];
  for (const raw of paths) {
    const relative = cwd !== void 0 && typeof raw === "string" && raw.trim() !== "" && !import_node_path8.default.isAbsolute(raw.trim());
    const candidate = !relative ? raw : cwd ? import_node_path8.default.resolve(cwd, raw) : "";
    if (!validGitCandidatePath(candidate)) {
      continue;
    }
    const found = branch(candidate);
    if (found !== "") {
      return found;
    }
  }
  return "";
}
function shouldUseProcessCWD(payloadCWD, fallbackCwd) {
  if (payloadCWD.trim() === "") {
    return true;
  }
  try {
    return import_node_path8.default.basename(fallbackCwd ?? process.cwd()) === import_node_path8.default.basename(payloadCWD);
  } catch {
    return false;
  }
}
function validGitCandidatePath(candidate) {
  const trimmed = candidate.trim();
  if (trimmed === "") {
    return false;
  }
  try {
    return import_node_fs9.default.statSync(trimmed).isDirectory();
  } catch {
    return false;
  }
}
function sanitizedBranch(raw) {
  raw = raw.trim();
  if (raw === "" || raw.length > 80) {
    return "";
  }
  for (const char of raw) {
    const ok = char >= "a" && char <= "z" || char >= "A" && char <= "Z" || char >= "0" && char <= "9" || char === "/" || char === "-" || char === "_" || char === ".";
    if (!ok) {
      return "";
    }
  }
  return raw;
}
function usage(write) {
  write("usage: agy-hud [statusline|daemon stop|quota refresh|title <set|get|clear|list>|doctor [--json]|version]\n");
}
function fcList() {
  try {
    return (0, import_node_child_process3.execFileSync)("fc-list", [":", "family"], {
      encoding: "utf8",
      timeout: 3e3,
      maxBuffer: 8 * 1024 * 1024,
      stdio: ["ignore", "pipe", "ignore"]
    });
  } catch {
    return null;
  }
}
function agyPluginList() {
  try {
    return (0, import_node_child_process3.execFileSync)("agy", ["plugin", "list", "--json"], {
      cwd: import_node_os4.default.tmpdir(),
      windowsHide: true,
      encoding: "utf8",
      timeout: 5e3,
      maxBuffer: 8 * 1024 * 1024,
      stdio: ["ignore", "pipe", "ignore"]
    });
  } catch {
    return null;
  }
}
function doctorDepsFromEnv() {
  return {
    version,
    nodeVersion: process.version,
    bunVersion: process.versions.bun,
    platform: process.platform,
    env: process.env,
    homedir: import_node_os4.default.homedir(),
    configPaths: configPaths(),
    userConfigPath: userConfigPath(),
    pluginConfigPaths: pluginConfigPaths(),
    readFile: (filePath) => {
      try {
        return import_node_fs9.default.readFileSync(filePath, "utf8");
      } catch {
        return null;
      }
    },
    listDir: (dirPath) => {
      try {
        return import_node_fs9.default.readdirSync(dirPath);
      } catch {
        return [];
      }
    },
    fcList,
    pluginList: agyPluginList,
    daemonMissing: () => {
      const dirs = (process.env.PATH ?? "").split(import_node_path8.default.delimiter);
      return ["dd", "sleep", "rm", "mkdir", "rmdir", "stat", "date", "awk", "cksum", "curl"].filter((name) => {
        const search = name === "curl" ? [...dirs, "/usr/bin"] : dirs;
        return !search.some((dir) => {
          try {
            import_node_fs9.default.accessSync(import_node_path8.default.join(dir, name), import_node_fs9.default.constants.X_OK);
            return true;
          } catch {
            return false;
          }
        });
      });
    }
  };
}
async function runCli(args, deps = {}) {
  const stdout = deps.stdout ?? ((chunk) => {
    process.stdout.write(chunk);
  });
  const stderr = deps.stderr ?? ((chunk) => {
    process.stderr.write(chunk);
  });
  const command = args[0] ?? "statusline";
  if (command === "version" || command === "--version" || command === "-v") {
    stdout(`${version}
`);
    return 0;
  }
  if (command === "statusline") {
    if (process.env.AGY_HUD_NESTED === "1") {
      await readStdin(deps.stdin ?? process.stdin, deps.stdinTimeoutMs ?? stdinTimeoutMs);
      return 0;
    }
    const cfg = loadFromPaths(configPaths());
    const raw = await readStdin(deps.stdin ?? process.stdin, deps.stdinTimeoutMs ?? stdinTimeoutMs);
    const payload = parsePayload(raw);
    const cachePath = quotaCacheWritePath();
    const [cache, ok, primaryUnloadable] = loadQuotaFromCandidates(quotaCacheReadCandidates());
    const cliVersion = safeCliVersion(payload?.version);
    const probeRejected = authRejectedFor(cachePath, cliVersion);
    const [displayCache, refreshed] = await refreshQuotaBeforeRenderIfNeeded(
      cachePath,
      ok ? cache : null,
      payload,
      deps.refreshQuota ?? ((cachePath2, signal) => refreshQuota(cachePath2, void 0, signal)),
      cliVersion,
      probeRejected,
      deps.sameFrameRefreshBudgetMs ?? sameFrameRefreshBudgetMs
    );
    triggerBackgroundRefreshIfNeeded(cachePath, displayCache, payload, primaryUnloadable && !refreshed, cliVersion, probeRejected, deps.searchPath);
    let tokenMetrics = null;
    if (cfg.showTokens || cfg.showTokenSpeed) {
      try {
        tokenMetrics = collectTokenMetrics(payload, {
          includeCounts: cfg.showTokens,
          includeSpeed: cfg.showTokenSpeed,
          homedir: deps.tokenMetricsHomedir,
          conversationsDir: deps.tokenMetricsConversationsDir,
          loadSqlite: deps.loadSqlite
        });
      } catch {
        tokenMetrics = null;
      }
    }
    stdout(`${renderStatusline(raw, cfg, displayCache, tokenMetrics, {
      titlesDir: deps.titlesDir,
      brainDir: deps.summaryBrainDir,
      homedir: deps.summaryHomedir,
      cwd: deps.cwd
    })}
`);
    return 0;
  }
  if (command === "daemon") {
    if (args.length > 2 || args.length === 2 && args[1] !== "stop") {
      usage(stderr);
      return args[1] === "--help" || args[1] === "-h" ? 0 : 2;
    }
    try {
      if (args[1] === "stop") {
        await stopDaemons();
        return 0;
      }
      const socketPath = process.env.AGY_HUD_DAEMON_SOCKET;
      if (!socketPath) {
        stderr("agy-hud daemon: hooks/status-line.sh starts the renderer when AGY_HUD_DAEMON=1 is set.\n");
        return 2;
      }
      const handle = await startStatuslineDaemon({
        socketPath,
        environmentKey: process.env.AGY_HUD_DAEMON_KEY,
        idleMs: deps.daemonIdleMs,
        bundlePath: __filename,
        renderRequest: async (raw, cwd, searchPath) => {
          let rendered = "";
          await runCli(["statusline"], {
            ...deps,
            stdin: import_node_stream.Readable.from([raw]),
            stdout: (chunk) => {
              rendered += chunk;
            },
            stderr: () => {
            },
            // dm_query allows 400 ms including rendering and IPC. On expiry the
            // working-to-idle transition still schedules the locked background refresh.
            sameFrameRefreshBudgetMs: Math.min(180, deps.sameFrameRefreshBudgetMs ?? sameFrameRefreshBudgetMs),
            stdinTimeoutMs: deps.stdinTimeoutMs ?? 500,
            cwd: cwd ?? "",
            // never fall back to the daemon's own directory
            searchPath
          });
          return rendered;
        }
      });
      if (handle === null) return 0;
      const onSignal = () => {
        void handle.close();
      };
      const ignoreHangup = () => {
      };
      process.on("SIGHUP", ignoreHangup);
      process.once("SIGINT", onSignal);
      process.once("SIGTERM", onSignal);
      try {
        await handle.closed;
      } finally {
        process.removeListener("SIGINT", onSignal);
        process.removeListener("SIGHUP", ignoreHangup);
        process.removeListener("SIGTERM", onSignal);
      }
      return 0;
    } catch (error) {
      stderr(`agy-hud daemon: ${error instanceof Error ? error.message : String(error)}
`);
      return 2;
    }
  }
  if (command === "title" || command === "summary") {
    return runTitleCommand(args.slice(1), stdout, stderr, deps.titlesDir ?? titlesDir());
  }
  if (command === "quota") {
    if (args[1] === "refresh") {
      const cachePath = quotaCacheWritePath();
      const lockPath = cachePath + ".lock";
      const flags = refreshFlags(args.slice(2));
      const cliVersion = flags.cliVersion;
      const commit = (save) => {
        if (!flags.background) return save();
        return withLockGuard(lockPath, () => {
          if (!ownsUsageLock(lockPath, flags.lockToken)) throw new Error("Quota refresh lost its lock.");
          return save();
        });
      };
      try {
        if (flags.background && !ownsUsageLock(lockPath, flags.lockToken)) return 2;
        const existingMarker = readRejectionMarker(cachePath, cliVersion);
        const reprobingExpiredDiscovery = existingMarker !== null && existingMarker.reason === "discovery" && isDiscoveryRetryDue(existingMarker, /* @__PURE__ */ new Date());
        let result = null;
        let resetWarning = null;
        if (existingMarker === null || reprobingExpiredDiscovery) {
          try {
            result = deps.refreshQuota ? await deps.refreshQuota(cachePath) : await refreshQuota(cachePath, void 0, void 0, commit);
          } catch (error) {
            if (!reprobingExpiredDiscovery) {
              throw error;
            }
            result = {
              ok: false,
              message: `Loopback quota refresh threw: ${error instanceof Error ? error.message : String(error)}`
            };
          }
          const probeResult = result;
          resetWarning = commit(() => recordAuthRejection(cachePath, probeResult, cliVersion, reprobingExpiredDiscovery));
        }
        const usageNeeded = result === null || !result.ok && (reprobingExpiredDiscovery || shouldFallbackToUsage(result));
        if (usageNeeded && (!flags.background || cliVersion !== "")) {
          const skip = flags.background ? usageSkipReason(cachePath, cliVersion, lockPath, flags.lockToken, /* @__PURE__ */ new Date()) : null;
          if (skip !== null) {
            result = skip;
          } else {
            const startedAt = /* @__PURE__ */ new Date();
            if (flags.background) commit(() => import_node_fs9.default.utimesSync(lockPath, startedAt, startedAt));
            const outcome = await (deps.usageQuota ?? (() => queryUsage()))();
            result = commit(() => {
              const saved = outcome.ok ? saveUsageCache(cachePath, outcome.quota, startedAt) : { ok: false, message: outcome.message };
              recordUsageOutcome(cachePath, cliVersion, saved.ok);
              return saved;
            });
          }
        }
        result ??= { ok: false, message: "No quota source was tried." };
        const message = resetWarning !== null ? `${result.message} (could not clear refusal records: ${resetWarning})` : result.message;
        stderr(`[quota_probe] ${message}
`);
        if (result.ok && result.summary) {
          stdout(`${result.summary}
`);
        }
        return result.ok ? 0 : 2;
      } catch (error) {
        stderr(`[quota_probe] ${error instanceof Error ? error.message : String(error)}
`);
        return 2;
      } finally {
        try {
          if (ownsUsageLock(lockPath, flags.lockToken)) {
            withLockGuard(lockPath, () => {
              if (ownsUsageLock(lockPath, flags.lockToken)) import_node_fs9.default.unlinkSync(lockPath);
            });
          }
        } catch {
        }
      }
    }
    usage(stderr);
    return 2;
  }
  if (command === "doctor") {
    const rest = args.slice(1);
    const json = rest.length === 1 && rest[0] === "--json";
    if (rest.length > 0 && !json) {
      usage(stderr);
      return 2;
    }
    const report = collectDoctorReport({ ...doctorDepsFromEnv(), ...deps.doctorDeps });
    stdout(json ? `${JSON.stringify(report, null, 2)}
` : formatDoctorReport(report));
    return 0;
  }
  if (command === "help" || command === "--help" || command === "-h") {
    usage(stderr);
    return 0;
  }
  usage(stderr);
  return 2;
}
function titleUsage(write) {
  write(
    "usage: agy-hud title set [--id <conversation_id>] <text>\n       agy-hud title get [--id <conversation_id>]\n       agy-hud title clear [--id <conversation_id>]\n       agy-hud title list\n"
  );
}
function parseTitleFlags(args) {
  let id;
  const rest = [];
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === "--") {
      rest.push(...args.slice(i + 1));
      break;
    }
    if (arg === "--id") {
      const next = args[i + 1];
      if (!next || next.startsWith("-")) return { rest, error: "Missing value for --id." };
      id = next;
      i += 1;
      continue;
    }
    if (arg.startsWith("--id=")) {
      const value = arg.slice("--id=".length);
      if (!value || value.startsWith("-")) return { rest, error: "Missing value for --id." };
      id = value;
      continue;
    }
    rest.push(arg);
  }
  return { id, rest };
}
function resolveTargetConversationId(explicitId) {
  return explicitId ?? process.env.ANTIGRAVITY_CONVERSATION_ID ?? "";
}
function runTitleCommand(args, stdout, stderr, dir) {
  const sub = args[0];
  if (!sub || sub === "help" || sub === "--help" || sub === "-h") {
    titleUsage(stderr);
    return sub ? 0 : 2;
  }
  try {
    return runTitleSubcommand(sub, args.slice(1), stdout, stderr, dir);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    stderr(`${sanitizeTitleText(message)}
`);
    return 2;
  }
}
function runTitleSubcommand(sub, args, stdout, stderr, dir) {
  const parsed = parseTitleFlags(args);
  const text = parsed.rest.join(" ").trim();
  const wellFormed = sub === "list" ? args.length === 0 : sub === "set" ? text !== "" : (sub === "get" || sub === "clear") && parsed.rest.length === 0;
  if (parsed.error || !wellFormed) {
    if (parsed.error) stderr(`${parsed.error}
`);
    titleUsage(stderr);
    return 2;
  }
  if (sub === "list") {
    const { titles, errors } = listCustomTitles(dir);
    for (const [id, title2] of titles) {
      stdout(`${id}	${title2}
`);
    }
    for (const [id, error] of errors) {
      const message = error instanceof Error ? error.message : String(error);
      stderr(`${sanitizeTitleText(`${id}: ${message}`)}
`);
    }
    return errors.length === 0 ? 0 : 2;
  }
  const conversationId = resolveTargetConversationId(parsed.id);
  if (conversationId === "") {
    stderr("No conversation given: pass --id <conversation_id> (see `agy conversations list`), or have the agent run this command in the conversation.\n");
    return 2;
  }
  if (sub === "get") {
    const current = getCustomTitle(conversationId, dir);
    if (current === "") {
      return 1;
    }
    stdout(`${current}
`);
    return 0;
  }
  if (sub === "clear") {
    const removed = clearCustomTitle(conversationId, dir);
    stdout(removed ? `Cleared custom summary for ${conversationId}.
` : `No custom summary set for ${conversationId}.
`);
    return 0;
  }
  stdout(`${conversationId}	${setCustomTitle(conversationId, text, dir)}
`);
  return 0;
}
function readStdin(stdin, timeoutMs) {
  return new Promise((resolve) => {
    let raw = "";
    let settled = false;
    const finish = () => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timer);
      stdin.removeListener("data", onData);
      stdin.removeListener("end", finish);
      stdin.removeListener("error", finish);
      stdin.on("error", () => {
      });
      stdin.pause();
      stdin.destroy?.();
      resolve(raw);
    };
    const onData = (chunk) => {
      raw += chunk;
      if (isCompleteJsonObject(raw)) {
        finish();
      }
    };
    const timer = setTimeout(finish, timeoutMs);
    stdin.setEncoding("utf8");
    stdin.on("data", onData);
    stdin.on("end", finish);
    stdin.on("error", finish);
  });
}
function isCompleteJsonObject(raw) {
  const text = raw.trim();
  if (!text.startsWith("{") || !text.endsWith("}")) {
    return false;
  }
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}
async function refreshQuotaBeforeRenderIfNeeded(cachePath, cache, payload, refresh, cliVersion, probeRejected, budgetMs) {
  if (probeRejected || !shouldRefreshBeforeRender(cachePath, payload, /* @__PURE__ */ new Date())) {
    return [cache, false];
  }
  const controller = new AbortController();
  let timer;
  try {
    const deadline = new Promise((resolve) => {
      timer = setTimeout(() => {
        resolve(null);
        controller.abort();
      }, budgetMs);
    });
    const result = await Promise.race([refresh(cachePath, controller.signal), deadline]);
    if (result === null || controller.signal.aborted) {
      return [cache, false];
    }
    recordAuthRejection(cachePath, result, cliVersion);
    if (!result.ok) {
      return [cache, false];
    }
    const [freshCache, ok] = load(cachePath);
    if (!ok) {
      return [cache, false];
    }
    saveStatuslineRefreshState(
      refreshStatePath(cachePath),
      mergeStatuslineRefreshState(null, payload, true, /* @__PURE__ */ new Date())
    );
    return [freshCache, true];
  } catch {
    return [cache, false];
  } finally {
    clearTimeout(timer);
  }
}
function shouldRefreshBeforeRender(cachePath, payload, now) {
  if (cachePath === "" || !payload) {
    return false;
  }
  const prevState = loadRefreshStateWithFallback(quotaCacheReadCandidates());
  const prevAgentState = prevState?.agentState ?? "";
  const agentState = normalizeAgentState(payload.agent_state);
  if (agentState !== "idle" || prevAgentState === "" || prevAgentState === "idle") {
    return false;
  }
  if (prevState?.lastActivityAt) {
    const last = new Date(prevState.lastActivityAt);
    if (!Number.isNaN(last.getTime()) && now.getTime() - last.getTime() < 5 * 1e3) {
      return false;
    }
  }
  return true;
}
function triggerBackgroundRefreshIfNeeded(cachePath, cache, payload = null, repairRefresh = false, cliVersion = "", probeRejected = false, searchPath) {
  const now = /* @__PURE__ */ new Date();
  const statePath = refreshStatePath(cachePath);
  const prevState = loadRefreshStateWithFallback(quotaCacheReadCandidates());
  const activityRefresh = shouldTriggerActivityRefresh(cache, payload, prevState, now);
  const nextState = mergeStatuslineRefreshState(prevState, payload, activityRefresh, now);
  saveStatuslineRefreshState(statePath, nextState);
  const lockPath = cachePath + ".lock";
  const lockToken = (0, import_node_crypto2.randomUUID)();
  if (probeRejected) {
    if (!usageRefreshDue(cache, payload, prevState, readRejectionMarker(cachePath, cliVersion), now)) return;
  } else if (!quotaCacheNeedsRefresh(cache, now) && !activityRefresh && !repairRefresh) {
    return;
  }
  if (takeUsageLock(lockPath, lockToken, now)) spawnQuotaRefresh(cliVersion, lockToken, searchPath);
}
function spawnQuotaRefresh(cliVersion, lockToken, searchPath) {
  try {
    const runtimeArgs = process.versions.bun ? [`--config=${import_node_path8.default.resolve(__dirname, "../bunfig.toml")}`] : [];
    const args = [
      ...runtimeArgs,
      __filename,
      "quota",
      "refresh",
      ...cliVersion ? ["--cli-version", cliVersion] : [],
      "--background",
      "--lock-token",
      lockToken
    ];
    const child = (0, import_node_child_process3.spawn)(process.argv[0], args, {
      ...searchPath ? { env: { ...process.env, PATH: searchPath } } : {},
      detached: true,
      stdio: "ignore",
      windowsHide: true
    });
    child.on("error", () => {
    });
    child.unref();
  } catch {
  }
}
var usageActiveFloorMs = 60 * 1e3;
var usageIdleFloorMs = 5 * 60 * 1e3;
var usageLockStaleMs = 120 * 1e3;
function refreshFlags(args) {
  const flags = { cliVersion: "", background: false, lockToken: "" };
  for (let index = 0; index < args.length; index += 1) {
    if (args[index] === "--cli-version") {
      flags.cliVersion = safeCliVersion(args[index + 1]);
      index += 1;
    } else if (args[index] === "--lock-token") {
      const token = args[index + 1] ?? "";
      flags.lockToken = /^[0-9A-Za-z-]{1,64}$/.test(token) ? token : "";
      index += 1;
    } else if (args[index] === "--background") {
      flags.background = true;
    }
  }
  return flags;
}
function ownsUsageLock(lockPath, token) {
  try {
    return token !== "" && import_node_fs9.default.readFileSync(lockPath, "utf8") === token;
  } catch {
    return false;
  }
}
function usageSkipReason(cachePath, cliVersion, lockPath, lockToken, now) {
  if (!ownsUsageLock(lockPath, lockToken)) {
    return { ok: false, message: "Skipped agy /usage: this refresh does not hold the lock." };
  }
  const retryAt = Date.parse(readRejectionMarker(cachePath, cliVersion)?.usageRetryAt ?? "");
  if (Number.isFinite(retryAt) && retryAt > now.getTime()) {
    return { ok: false, message: "Skipped agy /usage: backing off after a failure." };
  }
  const [cache, ok] = load(cachePath);
  const cacheTime = Date.parse(cache?.timestamp ?? "");
  if (ok && cache?.source === "usage" && cacheTime <= now.getTime() && now.getTime() - cacheTime < usageActiveFloorMs) {
    return { ok: true, message: "Skipped agy /usage: the cached quota is fresh." };
  }
  return null;
}
function usageRefreshDue(cache, payload, prevState, marker, now) {
  const retryAt = Date.parse(marker?.usageRetryAt ?? "");
  if (Number.isFinite(retryAt) && retryAt > now.getTime()) {
    return false;
  }
  const agentState = normalizeAgentState(payload?.agent_state);
  const prevAgentState = prevState?.agentState ?? "";
  const isActive = (value) => value !== "" && value !== "idle";
  const active = isActive(agentState) || isActive(prevAgentState);
  const cacheTime = Date.parse(cache?.timestamp ?? "");
  const age = Number.isFinite(cacheTime) ? now.getTime() - cacheTime : Infinity;
  return age < 0 || age > (active ? usageActiveFloorMs : usageIdleFloorMs);
}
function staleLock(name, now) {
  return Math.abs(now.getTime() - import_node_fs9.default.statSync(name).mtimeMs) > usageLockStaleMs;
}
function withLockGuard(lockPath, action) {
  const guard = lockPath + ".reaping";
  try {
    import_node_fs9.default.mkdirSync(guard, { mode: 448 });
  } catch (error) {
    if (error.code === "EEXIST" && staleLock(guard, /* @__PURE__ */ new Date())) {
      import_node_fs9.default.rmdirSync(guard);
    }
    throw error;
  }
  try {
    return action();
  } finally {
    import_node_fs9.default.rmdirSync(guard);
  }
}
function takeUsageLock(lockPath, token, now) {
  try {
    import_node_fs9.default.mkdirSync(import_node_path8.default.dirname(lockPath), { recursive: true, mode: 448 });
    if (import_node_fs9.default.existsSync(lockPath) && !staleLock(lockPath, now)) return false;
    return withLockGuard(lockPath, () => {
      if (import_node_fs9.default.existsSync(lockPath)) {
        if (!staleLock(lockPath, /* @__PURE__ */ new Date())) return false;
        import_node_fs9.default.unlinkSync(lockPath);
      }
      import_node_fs9.default.writeFileSync(lockPath, token, { encoding: "utf8", flag: "wx", mode: 384 });
      return true;
    });
  } catch {
    return false;
  }
}
function saveUsageCache(cachePath, quota, timestamp = /* @__PURE__ */ new Date()) {
  try {
    import_node_fs9.default.mkdirSync(import_node_path8.default.dirname(cachePath), { recursive: true, mode: 448 });
    const cache = { timestamp: timestamp.toISOString(), source: "usage", models: {}, quota };
    import_node_fs9.default.writeFileSync(cachePath, `${JSON.stringify(cache, null, 2)}
`, { encoding: "utf8", mode: 384 });
    import_node_fs9.default.chmodSync(cachePath, 384);
  } catch (error) {
    return { ok: false, message: `Could not write the quota cache: ${error instanceof Error ? error.message : String(error)}` };
  }
  const summary = Object.entries(quota).map(([key, bucket]) => {
    if (bucket.disabled) return `${key} disabled`;
    if (bucket.remaining_amount !== void 0) return `${key} ${formatQuotaAmount(bucket.remaining_amount)} left`;
    return `${key} ${Math.round((bucket.remaining_fraction ?? 0) * 100)}% left`;
  }).join(", ");
  return { ok: true, message: `Cached quota from agy /usage to ${cachePath}`, cachePath, summary };
}
function quotaCacheNeedsRefresh(cache, now = /* @__PURE__ */ new Date()) {
  if (!cache || !cache.timestamp) {
    return true;
  }
  try {
    const cacheTime = new Date(cache.timestamp);
    if (Number.isNaN(cacheTime.getTime()) || cacheTime > now) {
      return true;
    }
    const interval = cacheLooksUntouched(cache) ? untouchedQuotaRefreshMs : consumedQuotaRefreshMs;
    if (now.getTime() - cacheTime.getTime() > interval) {
      return true;
    }
  } catch {
    return true;
  }
  return false;
}
function parsePayload(input) {
  try {
    return JSON.parse(input);
  } catch {
    return null;
  }
}
function safeCliVersion(raw) {
  if (typeof raw !== "string") {
    return "";
  }
  if (raw === "." || raw === ".." || raw.includes("/") || raw.includes("\\") || import_node_path8.default.basename(raw) !== raw) {
    return "";
  }
  return /^[0-9A-Za-z][0-9A-Za-z.+-]{0,31}$/.test(raw) ? raw : "";
}
function authRejectedDir(cachePath) {
  return cachePath === "" ? "" : `${cachePath}.auth-rejected.d`;
}
function legacyAuthRejectedPath(cachePath) {
  return cachePath === "" ? "" : `${cachePath}.auth-rejected.json`;
}
function authRejectedFilePath(cachePath, cliVersion) {
  const safe = safeCliVersion(cliVersion);
  if (cachePath === "" || safe === "") {
    return "";
  }
  const encoded = Buffer.from(safe, "utf8").toString("hex");
  return import_node_path8.default.join(authRejectedDir(cachePath), `${encoded}.json`);
}
var maxRejectionVersions = 8;
var discoveryRetryMs = 30 * 60 * 1e3;
var staleMarkerTmpMs = 60 * 60 * 1e3;
function parseRejectionEntry(raw, expectedVersion, forceAuthReason = false) {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return null;
  }
  const entry = raw;
  if (typeof entry.cliVersion !== "string" || entry.cliVersion !== expectedVersion) {
    return null;
  }
  const reason = forceAuthReason ? "auth" : entry.reason === "discovery" ? "discovery" : "auth";
  const parsed = {
    cliVersion: expectedVersion,
    reason,
    rejectedAt: typeof entry.rejectedAt === "string" ? entry.rejectedAt : ""
  };
  if (reason === "discovery" && typeof entry.retryLoopbackAt === "string") {
    parsed.retryLoopbackAt = entry.retryLoopbackAt;
  }
  if (Number.isInteger(entry.usageFailures) && (entry.usageFailures ?? 0) > 0) {
    parsed.usageFailures = entry.usageFailures;
  }
  if (typeof entry.usageRetryAt === "string") {
    parsed.usageRetryAt = entry.usageRetryAt;
  }
  return parsed;
}
function readLegacyRejectionMarker(cachePath, cliVersion) {
  const legacyPath = legacyAuthRejectedPath(cachePath);
  const safe = safeCliVersion(cliVersion);
  if (legacyPath === "" || safe === "") {
    return null;
  }
  try {
    const raw = JSON.parse(import_node_fs9.default.readFileSync(legacyPath, "utf8"));
    return parseRejectionEntry(raw, safe, true);
  } catch {
    return null;
  }
}
function readRejectionMarker(cachePath, cliVersion) {
  const safe = safeCliVersion(cliVersion);
  const filePath = authRejectedFilePath(cachePath, safe);
  if (filePath === "") {
    return null;
  }
  try {
    const raw = JSON.parse(import_node_fs9.default.readFileSync(filePath, "utf8"));
    const entry = parseRejectionEntry(raw, safe);
    if (entry !== null) {
      return entry;
    }
  } catch {
  }
  return readLegacyRejectionMarker(cachePath, safe);
}
function pruneRejectionDir(dir) {
  let names;
  try {
    names = import_node_fs9.default.readdirSync(dir);
  } catch {
    return;
  }
  const nowMs = Date.now();
  const files = [];
  for (const name of names) {
    const filePath = import_node_path8.default.join(dir, name);
    if (name.startsWith(".tmp-")) {
      try {
        const stat = import_node_fs9.default.statSync(filePath);
        if (stat.isFile() && nowMs - stat.mtimeMs > staleMarkerTmpMs) {
          import_node_fs9.default.rmSync(filePath, { force: true });
        }
      } catch {
      }
      continue;
    }
    if (!name.endsWith(".json") || name.startsWith(".")) {
      continue;
    }
    try {
      const stat = import_node_fs9.default.statSync(filePath, { bigint: true });
      if (stat.isFile()) {
        files.push({ filePath, mtimeNs: stat.mtimeNs });
      }
    } catch {
    }
  }
  if (files.length <= maxRejectionVersions) {
    return;
  }
  files.sort((a, b) => a.mtimeNs < b.mtimeNs ? -1 : a.mtimeNs > b.mtimeNs ? 1 : 0);
  const excess = files.length - maxRejectionVersions;
  for (let i = 0; i < excess; i += 1) {
    try {
      import_node_fs9.default.rmSync(files[i].filePath, { force: true });
    } catch {
    }
  }
}
function writeRejectionMarker(cachePath, cliVersion, entry) {
  const filePath = authRejectedFilePath(cachePath, cliVersion);
  if (filePath === "") {
    return;
  }
  const dir = import_node_path8.default.dirname(filePath);
  import_node_fs9.default.mkdirSync(dir, { recursive: true, mode: 448 });
  import_node_fs9.default.chmodSync(dir, 448);
  const tmpPath = import_node_path8.default.join(dir, `.tmp-${(0, import_node_crypto2.randomUUID)()}`);
  try {
    import_node_fs9.default.writeFileSync(tmpPath, `${JSON.stringify(entry)}
`, { encoding: "utf8", mode: 384 });
    import_node_fs9.default.chmodSync(tmpPath, 384);
    import_node_fs9.default.renameSync(tmpPath, filePath);
  } catch (error) {
    try {
      import_node_fs9.default.rmSync(tmpPath, { force: true });
    } catch {
    }
    throw error;
  }
  if (readLegacyRejectionMarker(cachePath, cliVersion) !== null) {
    try {
      import_node_fs9.default.rmSync(legacyAuthRejectedPath(cachePath), { force: true });
    } catch {
    }
  }
  pruneRejectionDir(dir);
}
function deleteRejectionMarker(cachePath, cliVersion) {
  if (cliVersion === "") {
    const errors = [];
    try {
      import_node_fs9.default.rmSync(authRejectedDir(cachePath), { recursive: true, force: true });
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
    }
    try {
      import_node_fs9.default.rmSync(legacyAuthRejectedPath(cachePath), { force: true });
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
    }
    return errors.length > 0 ? errors.join("; ") : null;
  }
  const filePath = authRejectedFilePath(cachePath, cliVersion);
  if (filePath !== "") {
    import_node_fs9.default.rmSync(filePath, { force: true });
  }
  if (readLegacyRejectionMarker(cachePath, cliVersion) !== null) {
    import_node_fs9.default.rmSync(legacyAuthRejectedPath(cachePath), { force: true });
  }
  return null;
}
function authRejectedFor(cachePath, cliVersion) {
  return readRejectionMarker(cachePath, cliVersion) !== null;
}
function isDiscoveryRetryDue(entry, now) {
  const retryAt = Date.parse(entry.retryLoopbackAt ?? "");
  return !Number.isFinite(retryAt) || retryAt <= now.getTime();
}
function shouldFallbackToUsage(result) {
  return !result.ok && (result.authRejected === true || result.discoveryFailed === true);
}
function recordAuthRejection(cachePath, result, cliVersion, reprobingExpiredDiscovery = false) {
  if (cachePath === "") {
    return null;
  }
  try {
    if (result.ok) {
      return deleteRejectionMarker(cachePath, cliVersion);
    }
    const safe = safeCliVersion(cliVersion);
    if (safe === "") {
      return null;
    }
    const existing = readRejectionMarker(cachePath, safe);
    const now = /* @__PURE__ */ new Date();
    const backoffFields = {
      ...existing?.usageFailures ? { usageFailures: existing.usageFailures } : {},
      ...existing?.usageRetryAt ? { usageRetryAt: existing.usageRetryAt } : {}
    };
    if (result.authRejected === true) {
      if (existing?.reason === "auth") {
        return null;
      }
      writeRejectionMarker(cachePath, safe, {
        cliVersion: safe,
        reason: "auth",
        rejectedAt: now.toISOString(),
        ...backoffFields
      });
      return null;
    }
    if (result.discoveryFailed === true || reprobingExpiredDiscovery) {
      if (existing?.reason === "auth") {
        return null;
      }
      writeRejectionMarker(cachePath, safe, {
        cliVersion: safe,
        reason: "discovery",
        rejectedAt: existing?.rejectedAt || now.toISOString(),
        retryLoopbackAt: new Date(now.getTime() + discoveryRetryMs).toISOString(),
        ...backoffFields
      });
    }
  } catch {
  }
  return null;
}
function recordUsageOutcome(cachePath, cliVersion, ok) {
  const safe = safeCliVersion(cliVersion);
  if (safe === "") {
    return;
  }
  const entry = readRejectionMarker(cachePath, safe);
  if (!entry) {
    return;
  }
  try {
    if (ok) {
      writeRejectionMarker(cachePath, safe, {
        cliVersion: safe,
        reason: entry.reason,
        rejectedAt: entry.rejectedAt,
        ...entry.retryLoopbackAt ? { retryLoopbackAt: entry.retryLoopbackAt } : {}
      });
      return;
    }
    const failures = (entry.usageFailures ?? 0) + 1;
    const delayMs = Math.min(60 * 1e3 * 2 ** (failures - 1), 10 * 60 * 1e3);
    writeRejectionMarker(cachePath, safe, {
      ...entry,
      cliVersion: safe,
      usageFailures: failures,
      usageRetryAt: new Date(Date.now() + delayMs).toISOString()
    });
  } catch {
  }
}
function refreshStatePath(cachePath) {
  if (cachePath === "") {
    return "";
  }
  return `${cachePath}.statusline.json`;
}
function loadRefreshStateWithFallback(candidates) {
  for (const candidate of candidates) {
    const statePath = refreshStatePath(candidate);
    if (statePath === "") {
      continue;
    }
    if (import_node_fs9.default.existsSync(statePath)) {
      return loadStatuslineRefreshState(statePath);
    }
  }
  return null;
}
function loadStatuslineRefreshState(statePath) {
  if (statePath === "") {
    return null;
  }
  try {
    const raw = import_node_fs9.default.readFileSync(statePath, "utf8");
    const parsed = JSON.parse(raw);
    return {
      conversationId: typeof parsed.conversationId === "string" ? parsed.conversationId : "",
      agentState: typeof parsed.agentState === "string" ? parsed.agentState : "",
      lastActivityAt: typeof parsed.lastActivityAt === "string" ? parsed.lastActivityAt : void 0
    };
  } catch {
    return null;
  }
}
function saveStatuslineRefreshState(statePath, state2) {
  if (statePath === "") {
    return;
  }
  try {
    import_node_fs9.default.mkdirSync(import_node_path8.default.dirname(statePath), { recursive: true, mode: 448 });
    import_node_fs9.default.writeFileSync(statePath, `${JSON.stringify(state2, null, 2)}
`, { encoding: "utf8", mode: 384 });
  } catch {
  }
}
function mergeStatuslineRefreshState(prevState, payload, activityRefresh, now) {
  const next = {
    conversationId: prevState?.conversationId ?? "",
    agentState: prevState?.agentState ?? "",
    lastActivityAt: prevState?.lastActivityAt
  };
  if (payload) {
    next.conversationId = safeString(payload.conversation_id);
    next.agentState = normalizeAgentState(payload.agent_state);
  }
  if (activityRefresh) {
    next.lastActivityAt = now.toISOString();
  }
  return next;
}
function shouldTriggerActivityRefresh(cache, payload, prevState, now) {
  if (!payload) {
    return false;
  }
  const conversationId = safeString(payload.conversation_id);
  const agentState = normalizeAgentState(payload.agent_state);
  const prevConversationId = prevState?.conversationId ?? "";
  const prevAgentState = prevState?.agentState ?? "";
  const conversationChanged = conversationId !== "" && conversationId !== prevConversationId;
  const becameActive = agentState !== "" && agentState !== "idle" && agentState !== prevAgentState;
  const settledAfterActive = agentState === "idle" && prevAgentState !== "" && prevAgentState !== "idle";
  if (settledAfterActive) {
    return true;
  }
  if (!cacheLooksUntouched(cache) && !activeModelQuotaLooksUntouched(cache, payload)) {
    return false;
  }
  if (!conversationChanged && !becameActive && !settledAfterActive) {
    return false;
  }
  if (prevState?.lastActivityAt) {
    const last = new Date(prevState.lastActivityAt);
    if (!Number.isNaN(last.getTime()) && now.getTime() - last.getTime() < 5 * 1e3) {
      return false;
    }
  }
  return true;
}
function activeModelQuotaLooksUntouched(cache, payload) {
  if (!cache) {
    return false;
  }
  const model = payload.model?.display_name || payload.model?.id || "";
  if (model === "") {
    return false;
  }
  const [quota, ok] = matchModel(cache, model);
  if (!ok || quota === null) {
    return true;
  }
  return quota.remainingFraction >= 1;
}
function safeString(raw) {
  return typeof raw === "string" ? raw.trim() : "";
}
function normalizeAgentState(raw) {
  return safeString(raw).toLowerCase();
}
function cacheLooksUntouched(cache) {
  if (!cache || !cache.models) {
    return false;
  }
  const quotas = Object.values(cache.models);
  if (quotas.length === 0) {
    return true;
  }
  for (const quota of quotas) {
    if (quota.remainingFraction < 1) {
      return false;
    }
  }
  return true;
}
if (require.main === module) {
  runCli(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  });
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  configPaths,
  doctorDepsFromEnv,
  pluginConfigPaths,
  quotaCacheNeedsRefresh,
  quotaCacheReadCandidates,
  quotaCacheWritePath,
  renderStatusline,
  runCli,
  sameFrameRefreshBudgetMs,
  stdinTimeoutMs,
  userConfigPath,
  version
});
