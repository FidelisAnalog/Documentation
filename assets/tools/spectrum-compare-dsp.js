/* Same-Passage LTAS Difference. Published to myhi.fi from https://github.com/FidelisAnalog/Same-Passage-LTAS-Difference: edit it there, not in the site's copy.
   (c) 2026 John P. Jones III. Common Public Attribution License 1.0: https://github.com/FidelisAnalog/Same-Passage-LTAS-Difference/blob/main/LICENSE */
/* ============================================================================
 * Spectrum Comparison — DSP engine
 * ----------------------------------------------------------------------------
 * Pure, dependency-free signal processing, shared by the browser app
 * (spectrum-compare.js) and the Node verification script. No DOM, no Web Audio.
 *
 * Ported from fr_compare.py (browncat117). The idea: several recordings of the
 * SAME music through different playback chains. The music cancels when one
 * recording's spectrum is subtracted from another's (in dB), leaving the
 * difference between the two chains. The subtracted recording is the reference.
 *
 * Pipeline, matching scipy.signal.welch(window='hann', detrend='constant',
 * scaling='density', return_onesided=True):
 *   1. Long-term average power spectrum per channel (Welch's method).
 *   2. 1/6-octave smoothing on a 1/24-octave grid from 20 Hz.
 *   3. Difference vs a chosen reference, 10*log10(P / P_ref) in dB.
 *   4. Level matching: shift each difference curve to average 0 dB over a band.
 * ==========================================================================*/
(function (root) {
  "use strict";

  // -------------------------------------------------------------- defaults
  var DEFAULTS = {
    nperseg: 32768,     // samples per Welch segment (Hann, 50% overlap)
    smoothOct: 1 / 6,   // smoothing window width, octaves
    normLo: 500,        // level-match band lower bound, Hz
    normHi: 2000,       // level-match band upper bound, Hz
    gridLo: 20,         // 1/24-octave grid start, Hz
    gridHi: 21000,      // 1/24-octave grid nominal top, Hz
  };

  // ------------------------------------------------------- 1/24-octave grid
  // FC = gridLo * 2^(k/24), k = 0 .. floor(log2(gridHi/gridLo)*24)
  function makeGrid(gridLo, gridHi) {
    gridLo = gridLo || DEFAULTS.gridLo;
    gridHi = gridHi || DEFAULTS.gridHi;
    var kMax = Math.floor(Math.log2(gridHi / gridLo) * 24);
    var fc = new Float64Array(kMax + 1);
    for (var k = 0; k <= kMax; k++) fc[k] = gridLo * Math.pow(2, k / 24);
    return fc;
  }

  // ------------------------------------------------------------------- FFT
  // Iterative in-place radix-2 complex FFT. Twiddles + bit-reversal cached per N.
  var fftCache = {};
  function fftTables(n) {
    if (fftCache[n]) return fftCache[n];
    var rev = new Uint32Array(n);
    var bits = Math.log2(n);
    for (var i = 0; i < n; i++) {
      var x = i, r = 0;
      for (var b = 0; b < bits; b++) { r = (r << 1) | (x & 1); x >>= 1; }
      rev[i] = r >>> 0;
    }
    // twiddle factors for the largest stage; smaller stages stride into these
    var cos = new Float64Array(n / 2), sin = new Float64Array(n / 2);
    for (var j = 0; j < n / 2; j++) {
      var ang = -2 * Math.PI * j / n;
      cos[j] = Math.cos(ang);
      sin[j] = Math.sin(ang);
    }
    return (fftCache[n] = { rev: rev, cos: cos, sin: sin });
  }

  function fft(re, im) {
    var n = re.length;
    var t = fftTables(n);
    var rev = t.rev, cos = t.cos, sin = t.sin;
    var i, j;
    // bit-reversal permutation
    for (i = 0; i < n; i++) {
      j = rev[i];
      if (j > i) {
        var tr = re[i]; re[i] = re[j]; re[j] = tr;
        var ti = im[i]; im[i] = im[j]; im[j] = ti;
      }
    }
    // Danielson-Lanczos
    for (var len = 2; len <= n; len <<= 1) {
      var half = len >> 1;
      var stride = n / len;
      for (i = 0; i < n; i += len) {
        var k = 0;
        for (j = i; j < i + half; j++) {
          var wr = cos[k], wi = sin[k];
          var p = j + half;
          var xr = re[p], xi = im[p];
          var br = xr * wr - xi * wi;
          var bi = xr * wi + xi * wr;
          re[p] = re[j] - br;
          im[p] = im[j] - bi;
          re[j] += br;
          im[j] += bi;
          k += stride;
        }
      }
    }
  }

  // ------------------------------------------------------- Hann (periodic)
  // scipy get_window('hann', N, fftbins=True): w[n] = 0.5 - 0.5*cos(2*pi*n/N)
  function hannPeriodic(n) {
    var w = new Float64Array(n);
    for (var i = 0; i < n; i++) w[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / n);
    return w;
  }

  // --------------------------------------------------------- Welch spectrum
  // One-sided power spectral density (V^2/Hz), matching scipy defaults.
  // Returns { f, Pxx, nseg, nperseg }.
  function largestPow2LE(x) { var p = 1; while (p * 2 <= x) p *= 2; return p; }

  function welch(x, fs, nperseg) {
    nperseg = nperseg || DEFAULTS.nperseg;
    if (nperseg > x.length) nperseg = largestPow2LE(x.length);
    // force power of two for the radix-2 FFT
    if ((nperseg & (nperseg - 1)) !== 0) nperseg = largestPow2LE(nperseg);
    if (nperseg < 2) throw new Error("signal too short");

    var noverlap = nperseg >> 1;
    var step = nperseg - noverlap;
    var win = hannPeriodic(nperseg);
    var winSS = 0;
    for (var wi = 0; wi < nperseg; wi++) winSS += win[wi] * win[wi];
    var scale = 1 / (fs * winSS);

    var nfreq = (nperseg >> 1) + 1;
    var Pxx = new Float64Array(nfreq);
    var re = new Float64Array(nperseg);
    var im = new Float64Array(nperseg);

    var nseg = 0;
    for (var start = 0; start + nperseg <= x.length; start += step) {
      // detrend = 'constant' (subtract segment mean)
      var mean = 0, i;
      for (i = 0; i < nperseg; i++) mean += x[start + i];
      mean /= nperseg;
      for (i = 0; i < nperseg; i++) { re[i] = (x[start + i] - mean) * win[i]; im[i] = 0; }
      fft(re, im);
      for (var k = 0; k < nfreq; k++) {
        var p = (re[k] * re[k] + im[k] * im[k]) * scale;
        if (k > 0 && k < nfreq - 1) p *= 2; // one-sided (nperseg even)
        Pxx[k] += p;
      }
      nseg++;
    }
    if (nseg === 0) throw new Error("signal shorter than one segment");
    for (var m = 0; m < nfreq; m++) Pxx[m] /= nseg;

    var f = new Float64Array(nfreq);
    for (var ff = 0; ff < nfreq; ff++) f[ff] = ff * fs / nperseg;
    return { f: f, Pxx: Pxx, nseg: nseg, nperseg: nperseg };
  }

  // ----------------------------------------------------------- smoothing
  // Mean power in a window `width` octaves wide around each grid frequency.
  function smooth(f, Pxx, fc, width) {
    width = width || DEFAULTS.smoothOct;
    var out = new Float64Array(fc.length);
    var half = width / 2;
    for (var k = 0; k < fc.length; k++) {
      var c = fc[k];
      var lo = c * Math.pow(2, -half);
      var hi = c * Math.pow(2, half);
      var sum = 0, cnt = 0;
      for (var i = 0; i < f.length; i++) {
        if (f[i] >= lo && f[i] < hi) { sum += Pxx[i]; cnt++; }
      }
      if (cnt === 0) {
        // nearest bin
        var best = 0, bestd = Infinity;
        for (var j = 0; j < f.length; j++) {
          var d = Math.abs(f[j] - c);
          if (d < bestd) { bestd = d; best = j; }
        }
        out[k] = Pxx[best];
      } else {
        out[k] = sum / cnt;
      }
    }
    return out;
  }

  // ----------------------------------------------------------- difference
  // 10*log10(smoothA / smoothB). When match !== false, shifted so its mean over
  // [normLo,normHi] = 0; when match === false, returned unshifted (true levels).
  function difference(smA, smB, fc, normLo, normHi, match) {
    normLo = normLo || DEFAULTS.normLo;
    normHi = normHi || DEFAULTS.normHi;
    var r = new Float64Array(fc.length);
    for (var k = 0; k < fc.length; k++) r[k] = 10 * Math.log10(smA[k] / smB[k]);
    if (match === false) return r;
    var sum = 0, cnt = 0;
    for (var i = 0; i < fc.length; i++) {
      if (fc[i] >= normLo && fc[i] <= normHi) { sum += r[i]; cnt++; }
    }
    var off = cnt ? sum / cnt : 0;
    for (var j = 0; j < fc.length; j++) r[j] -= off;
    return r;
  }

  function spectrumDb(sm) {
    var out = new Float64Array(sm.length);
    for (var k = 0; k < sm.length; k++) out[k] = 10 * Math.log10(sm[k]);
    return out;
  }

  // interpolate a curve (defined on fc) at frequency hz, in log-frequency
  function at(curve, fc, hz) {
    var lx = Math.log(hz);
    if (hz <= fc[0]) return curve[0];
    if (hz >= fc[fc.length - 1]) return curve[curve.length - 1];
    for (var i = 1; i < fc.length; i++) {
      if (fc[i] >= hz) {
        var x0 = Math.log(fc[i - 1]), x1 = Math.log(fc[i]);
        var t = (lx - x0) / (x1 - x0);
        return curve[i - 1] + t * (curve[i] - curve[i - 1]);
      }
    }
    return curve[curve.length - 1];
  }

  // average two dB curves (used for the "Mean" channel view)
  function meanDb(a, b) {
    var out = new Float64Array(a.length);
    for (var i = 0; i < a.length; i++) out[i] = (a[i] + b[i]) / 2;
    return out;
  }

  // ------------------------------------------------- per-file analysis
  // channelData: array of Float32Array (one per channel). Returns the smoothed
  // LINEAR power per channel on the fc grid, plus the dB spectrum per channel.
  // Keeps only small arrays so the caller can discard the raw PCM afterwards.
  function analyzeFile(channelData, fs, opts) {
    opts = opts || {};
    var fc = opts.fc || makeGrid(opts.gridLo, opts.gridHi);
    var nperseg = opts.nperseg || DEFAULTS.nperseg;
    var width = opts.smoothOct || DEFAULTS.smoothOct;
    var smoothPow = [];
    var specDb = [];
    var nseg = 0, usedNperseg = nperseg;
    for (var ch = 0; ch < channelData.length; ch++) {
      var w = welch(channelData[ch], fs, nperseg);
      nseg = w.nseg; usedNperseg = w.nperseg;
      var sm = smooth(w.f, w.Pxx, fc, width);
      smoothPow.push(sm);
      specDb.push(spectrumDb(sm));
    }
    return {
      fc: fc,
      smoothPow: smoothPow,   // [ch] -> Float64Array, linear power
      specDb: specDb,         // [ch] -> Float64Array, dB
      numChannels: channelData.length,
      sampleRate: fs,
      nseg: nseg,
      nperseg: usedNperseg,
    };
  }

  // ===================================================================
  // Decoders for lossless containers. FLAC is NOT decoded here (it needs
  // Web Audio in the browser); the app handles FLAC separately. These two
  // give the Node verifier and the browser exact PCM with no resampling.
  // ===================================================================

  function toU8(buf) {
    if (buf instanceof Uint8Array) return buf;
    if (buf instanceof ArrayBuffer) return new Uint8Array(buf);
    if (buf && buf.buffer) return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
    throw new Error("unsupported buffer");
  }

  function fourcc(u8, off) {
    return String.fromCharCode(u8[off], u8[off + 1], u8[off + 2], u8[off + 3]);
  }

  // ------------------------------------------------------------ WAV (RIFF)
  function parseWav(buf) {
    var u8 = toU8(buf);
    var dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    if (fourcc(u8, 0) !== "RIFF" || fourcc(u8, 8) !== "WAVE") {
      throw new Error("not a WAV/RIFF file");
    }
    var fmt = null, dataOff = -1, dataLen = 0;
    var pos = 12;
    while (pos + 8 <= u8.length) {
      var id = fourcc(u8, pos);
      var sz = dv.getUint32(pos + 4, true);
      var body = pos + 8;
      if (id === "fmt ") {
        var audioFormat = dv.getUint16(body, true);
        var numChannels = dv.getUint16(body + 2, true);
        var sampleRate = dv.getUint32(body + 4, true);
        var bitsPerSample = dv.getUint16(body + 14, true);
        if (audioFormat === 0xFFFE && sz >= 40) {
          // WAVE_FORMAT_EXTENSIBLE: real format in SubFormat GUID's first 2 bytes
          audioFormat = dv.getUint16(body + 24, true);
        }
        fmt = { audioFormat: audioFormat, numChannels: numChannels, sampleRate: sampleRate, bitsPerSample: bitsPerSample };
      } else if (id === "data") {
        dataOff = body;
        dataLen = sz;
      }
      pos = body + sz + (sz & 1); // chunks are word-aligned
    }
    if (!fmt) throw new Error("WAV: no fmt chunk");
    if (dataOff < 0) throw new Error("WAV: no data chunk");
    if (dataOff + dataLen > u8.length) dataLen = u8.length - dataOff; // tolerate truncated size

    var nch = fmt.numChannels;
    var bytesPer = fmt.bitsPerSample / 8;
    var frameBytes = bytesPer * nch;
    var nFrames = Math.floor(dataLen / frameBytes);
    var channels = [];
    for (var c = 0; c < nch; c++) channels.push(new Float32Array(nFrames));

    var isFloat = fmt.audioFormat === 3;
    var i, ch, o;
    if (isFloat && fmt.bitsPerSample === 32) {
      for (i = 0; i < nFrames; i++) for (ch = 0; ch < nch; ch++) {
        o = dataOff + (i * nch + ch) * 4;
        channels[ch][i] = dv.getFloat32(o, true);
      }
    } else if (isFloat && fmt.bitsPerSample === 64) {
      for (i = 0; i < nFrames; i++) for (ch = 0; ch < nch; ch++) {
        o = dataOff + (i * nch + ch) * 8;
        channels[ch][i] = dv.getFloat64(o, true);
      }
    } else if (fmt.bitsPerSample === 16) {
      for (i = 0; i < nFrames; i++) for (ch = 0; ch < nch; ch++) {
        o = dataOff + (i * nch + ch) * 2;
        channels[ch][i] = dv.getInt16(o, true) / 32768;
      }
    } else if (fmt.bitsPerSample === 24) {
      for (i = 0; i < nFrames; i++) for (ch = 0; ch < nch; ch++) {
        o = dataOff + (i * nch + ch) * 3;
        var b0 = u8[o], b1 = u8[o + 1], b2 = u8[o + 2];
        var v = (b2 << 16) | (b1 << 8) | b0;
        if (v & 0x800000) v |= ~0xFFFFFF; // sign-extend
        channels[ch][i] = v / 8388608;
      }
    } else if (fmt.bitsPerSample === 32) {
      for (i = 0; i < nFrames; i++) for (ch = 0; ch < nch; ch++) {
        o = dataOff + (i * nch + ch) * 4;
        channels[ch][i] = dv.getInt32(o, true) / 2147483648;
      }
    } else {
      throw new Error("WAV: unsupported bit depth " + fmt.bitsPerSample);
    }
    return { sampleRate: fmt.sampleRate, channelData: channels, numChannels: nch };
  }

  // ------------------------------------------------------------ AIFF / AIFC
  function readF80(dv, off) {
    // IEEE 754 80-bit extended (big-endian) — sample rate in COMM
    var expon = (dv.getUint8(off) << 8) | dv.getUint8(off + 1);
    var hiMant = (dv.getUint8(off + 2) * 0x1000000) + (dv.getUint8(off + 3) << 16) +
                 (dv.getUint8(off + 4) << 8) + dv.getUint8(off + 5);
    var loMant = (dv.getUint8(off + 6) * 0x1000000) + (dv.getUint8(off + 7) << 16) +
                 (dv.getUint8(off + 8) << 8) + dv.getUint8(off + 9);
    var sign = (expon & 0x8000) ? -1 : 1;
    expon &= 0x7FFF;
    if (expon === 0 && hiMant === 0 && loMant === 0) return 0;
    if (expon === 0x7FFF) return Infinity;
    expon -= 16383;
    return sign * (hiMant * Math.pow(2, expon - 31) + loMant * Math.pow(2, expon - 63));
  }

  function parseAiff(buf) {
    var u8 = toU8(buf);
    var dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    if (fourcc(u8, 0) !== "FORM") throw new Error("not an AIFF file");
    var formType = fourcc(u8, 8); // 'AIFF' or 'AIFC'
    if (formType !== "AIFF" && formType !== "AIFC") throw new Error("not an AIFF file");

    var comm = null, ssndOff = -1, ssndLen = 0, ssndOffsetField = 0;
    var pos = 12;
    while (pos + 8 <= u8.length) {
      var id = fourcc(u8, pos);
      var sz = dv.getUint32(pos + 4, false); // big-endian
      var body = pos + 8;
      if (id === "COMM") {
        var numChannels = dv.getUint16(body, false);
        var numFrames = dv.getUint32(body + 2, false);
        var bitsPerSample = dv.getUint16(body + 6, false);
        var sampleRate = readF80(dv, body + 8);
        var compression = "NONE";
        if (formType === "AIFC" && sz >= 22) compression = fourcc(u8, body + 18);
        comm = { numChannels: numChannels, numFrames: numFrames, bitsPerSample: bitsPerSample, sampleRate: sampleRate, compression: compression };
      } else if (id === "SSND") {
        ssndOffsetField = dv.getUint32(body, false);
        ssndOff = body + 8 + ssndOffsetField;
        ssndLen = sz - 8 - ssndOffsetField;
      }
      pos = body + sz + (sz & 1);
    }
    if (!comm) throw new Error("AIFF: no COMM chunk");
    if (ssndOff < 0) throw new Error("AIFF: no SSND chunk");

    var comp = comm.compression;
    var isFloat = (comp === "fl32" || comp === "FL32" || comp === "fl64" || comp === "FL64");
    var littleEndian = (comp === "sowt" || comp === "SOWT");
    if (!(comp === "NONE" || comp === "sowt" || comp === "SOWT" || comp === "twos" || comp === "TWOS" || isFloat)) {
      throw new Error("AIFF: compressed/lossy data (" + comp + ") not supported");
    }

    var nch = comm.numChannels;
    var bytesPer = comm.bitsPerSample / 8;
    var nFrames = comm.numFrames;
    var channels = [];
    for (var c = 0; c < nch; c++) channels.push(new Float32Array(nFrames));
    var i, ch, o;

    if (isFloat && comm.bitsPerSample === 32) {
      for (i = 0; i < nFrames; i++) for (ch = 0; ch < nch; ch++) {
        o = ssndOff + (i * nch + ch) * 4;
        channels[ch][i] = dv.getFloat32(o, littleEndian);
      }
    } else if (comm.bitsPerSample === 16) {
      for (i = 0; i < nFrames; i++) for (ch = 0; ch < nch; ch++) {
        o = ssndOff + (i * nch + ch) * 2;
        channels[ch][i] = dv.getInt16(o, littleEndian) / 32768;
      }
    } else if (comm.bitsPerSample === 24) {
      for (i = 0; i < nFrames; i++) for (ch = 0; ch < nch; ch++) {
        o = ssndOff + (i * nch + ch) * 3;
        var v;
        if (littleEndian) {
          v = (u8[o + 2] << 16) | (u8[o + 1] << 8) | u8[o];
        } else {
          v = (u8[o] << 16) | (u8[o + 1] << 8) | u8[o + 2];
        }
        if (v & 0x800000) v |= ~0xFFFFFF;
        channels[ch][i] = v / 8388608;
      }
    } else if (comm.bitsPerSample === 32) {
      for (i = 0; i < nFrames; i++) for (ch = 0; ch < nch; ch++) {
        o = ssndOff + (i * nch + ch) * 4;
        channels[ch][i] = dv.getInt32(o, littleEndian) / 2147483648;
      }
    } else {
      throw new Error("AIFF: unsupported bit depth " + comm.bitsPerSample);
    }
    return { sampleRate: comm.sampleRate, channelData: channels, numChannels: nch };
  }

  // ------------------------------------------------- format sniffing
  // Returns 'wav' | 'aiff' | 'flac' | 'lossy:<name>' | 'unknown'
  function sniffFormat(buf) {
    var u8 = toU8(buf);
    if (u8.length < 12) return "unknown";
    var m4 = fourcc(u8, 0);
    if (m4 === "RIFF" && fourcc(u8, 8) === "WAVE") return "wav";
    if (m4 === "FORM") {
      var ft = fourcc(u8, 8);
      if (ft === "AIFF" || ft === "AIFC") return "aiff";
    }
    if (m4 === "fLaC") return "flac";
    // lossy containers we must reject
    if (u8[0] === 0x49 && u8[1] === 0x44 && u8[2] === 0x33) return "lossy:MP3"; // 'ID3'
    if (u8[0] === 0xFF && (u8[1] & 0xE0) === 0xE0) return "lossy:MP3";          // MPEG sync
    if (m4 === "OggS") return "lossy:Ogg";                                      // Ogg Vorbis/Opus
    if (m4 === "fLaC") return "flac";
    // ISO-BMFF (m4a/aac): 'ftyp' at offset 4
    if (fourcc(u8, 4) === "ftyp") {
      var brand = fourcc(u8, 8);
      if (brand.indexOf("M4A") === 0 || brand.indexOf("mp4") === 0 || brand.indexOf("isom") === 0) return "lossy:AAC";
    }
    if (u8[0] === 0x30 && u8[1] === 0x26 && u8[2] === 0xB2 && u8[3] === 0x75) return "lossy:WMA";
    return "unknown";
  }

  // read FLAC STREAMINFO sample rate (so the app can decode at native rate)
  function flacSampleRate(buf) {
    var u8 = toU8(buf);
    if (fourcc(u8, 0) !== "fLaC") throw new Error("not a FLAC file");
    // first metadata block header at offset 4; STREAMINFO is always first
    var pos = 4;
    var blockType = u8[pos] & 0x7F;
    if (blockType !== 0) throw new Error("FLAC: first block is not STREAMINFO");
    var body = pos + 4;
    // STREAMINFO: sample rate is 20 bits starting at byte offset 10 of the body
    var b10 = u8[body + 10], b11 = u8[body + 11], b12 = u8[body + 12];
    var sampleRate = (b10 << 12) | (b11 << 4) | (b12 >> 4);
    return sampleRate;
  }

  function decodeLossless(buf) {
    var fmt = sniffFormat(buf);
    if (fmt === "wav") return parseWav(buf);
    if (fmt === "aiff") return parseAiff(buf);
    if (fmt === "flac") throw new Error("FLAC must be decoded via Web Audio");
    if (fmt.indexOf("lossy:") === 0) throw new Error("lossy format rejected: " + fmt.slice(6));
    throw new Error("unrecognized or unsupported format");
  }

  var api = {
    DEFAULTS: DEFAULTS,
    makeGrid: makeGrid,
    fft: fft,
    hannPeriodic: hannPeriodic,
    welch: welch,
    smooth: smooth,
    difference: difference,
    spectrumDb: spectrumDb,
    at: at,
    meanDb: meanDb,
    analyzeFile: analyzeFile,
    parseWav: parseWav,
    parseAiff: parseAiff,
    sniffFormat: sniffFormat,
    flacSampleRate: flacSampleRate,
    decodeLossless: decodeLossless,
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.SpectrumDSP = api;
})(typeof self !== "undefined" ? self : this);
