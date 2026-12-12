/* Same-Passage LTAS Difference. Published to myhi.fi from https://github.com/FidelisAnalog/Same-Passage-LTAS-Difference: edit it there, not in the site's copy.
   (c) 2026 John P. Jones III. Common Public Attribution License 1.0: https://github.com/FidelisAnalog/Same-Passage-LTAS-Difference/blob/main/LICENSE */
"use strict";
(function () {
  var h = React.createElement;
  var useState = React.useState;
  var useMemo = React.useMemo;
  var useEffect = React.useEffect;
  var useRef = React.useRef;

  var DSP = window.SpectrumDSP;

  // Series colors, chosen to read on both the dark UI and a white PNG export.
  var PALETTE = ["#3b82f6", "#f97316", "#22c55e", "#a855f7", "#d4a017",
    "#ec4899", "#06b6d4", "#ef4444", "#6aa50f", "#8b5cf6"];

  var TABLE_HZ = [30, 50, 100, 200, 500, 1000, 2000, 3000, 5000, 7000,
    10000, 12000, 14000, 16000, 18000, 20000];

  var NPERSEG = 32768; // the method's segment length (fixed)

  var _uid = 0;
  function uid() { return "f" + (++_uid); }
  function tick() { return new Promise(function (r) { setTimeout(r, 0); }); }

  // ============================================================
  // DECODE — lossless only, no resampling
  // ============================================================
  function decodeAudioData(ctx, ab) {
    return new Promise(function (res, rej) {
      var p = ctx.decodeAudioData(ab, res, rej);
      if (p && p.then) p.then(res, rej);
    });
  }

  function decodeFlac(ab, u8) {
    var rate = DSP.flacSampleRate(u8);
    var Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!Ctx) return Promise.reject({ kind: "noflac" });
    // Context created at the file's native rate → decodeAudioData does not resample.
    var ctx = new Ctx(2, 1, rate);
    return decodeAudioData(ctx, ab.slice(0)).then(function (audioBuf) {
      var chans = [];
      for (var c = 0; c < audioBuf.numberOfChannels; c++) chans.push(audioBuf.getChannelData(c));
      return {
        sampleRate: audioBuf.sampleRate,
        channelData: chans,
        numChannels: audioBuf.numberOfChannels,
        resampled: Math.abs(audioBuf.sampleRate - rate) > 1,
      };
    });
  }

  function loadFile(file) {
    return file.arrayBuffer().then(function (ab) {
      var u8 = new Uint8Array(ab);
      var fmt = DSP.sniffFormat(u8);
      if (fmt.indexOf("lossy:") === 0) return Promise.reject({ kind: "lossy", name: fmt.slice(6) });
      if (fmt === "wav") return DSP.parseWav(u8);
      if (fmt === "aiff") return DSP.parseAiff(u8);
      if (fmt === "flac") return decodeFlac(ab, u8);
      return Promise.reject({ kind: "unknown" });
    });
  }

  function errMsg(err) {
    if (!err) return "could not read file";
    if (err.kind === "lossy") return "lossy format (" + err.name + ") rejected — the decoder would alter the samples";
    if (err.kind === "unknown") return "unrecognized format — WAV, FLAC or AIFF only";
    if (err.kind === "noflac") return "this browser can't decode FLAC";
    if (err.message) return err.message;
    return String(err);
  }

  // Welch per channel (up to 2), with a yield before each so the UI can paint.
  function analyze(decoded) {
    var chans = decoded.channelData;
    var nUse = Math.min(2, chans.length);
    var psd = [];
    var fRaw = null, nseg = 0, usedNperseg = NPERSEG;
    var i = 0;
    function step() {
      if (i >= nUse) {
        if (nUse === 1) psd.push(psd[0]); // mono: R mirrors L
        return Promise.resolve({
          fRaw: fRaw, PxxRaw: psd, sampleRate: decoded.sampleRate,
          nseg: nseg, nperseg: usedNperseg, numChannels: chans.length,
          resampled: !!decoded.resampled,
        });
      }
      return tick().then(function () {
        var w = DSP.welch(chans[i], decoded.sampleRate, NPERSEG);
        fRaw = w.f; nseg = w.nseg; usedNperseg = w.nperseg;
        psd.push(w.Pxx);
        i++;
        return step();
      });
    }
    return step();
  }

  // ============================================================
  // SMALL COMPONENTS
  // ============================================================
  function ToggleGroup(props) {
    return h("div", { className: "sc-toggle-group" },
      props.options.map(function (opt) {
        var active = opt.value === props.value;
        return h("button", {
          key: String(opt.value),
          className: "sc-toggle-btn" + (active ? " sc-toggle-active" : ""),
          onClick: function () { props.onChange(opt.value); },
        }, opt.label);
      })
    );
  }

  function Switch(props) {
    return h("button", {
      className: "sc-switch" + (props.value ? " sc-switch-on" : ""),
      role: "switch", "aria-checked": props.value ? "true" : "false",
      onClick: function () { props.onChange(!props.value); },
    }, h("span", { className: "sc-switch-knob" }));
  }

  function Panel(props) {
    return h("div", { className: "sc-panel" },
      h("div", { className: "sc-panel-header", onClick: props.onToggle },
        h("div", { className: "sc-panel-dot", style: { background: props.color } }),
        h("span", { className: "sc-panel-title" }, props.title),
        h("span", { className: "sc-panel-chevron" }, props.collapsed ? "▶" : "▼")
      ),
      !props.collapsed ? h("div", { className: "sc-panel-content" }, props.children) : null
    );
  }

  function statusMeta(f) {
    if (f.status === "error") return f.error;
    if (f.status === "decoding") return "decoding…";
    if (f.status === "analyzing") return "analyzing…";
    if (f.status === "pending") return "queued…";
    if (f.status === "done") {
      var ch = f.numChannels === 1 ? "mono" : (f.numChannels === 2 ? "stereo" : f.numChannels + "ch");
      var bits = (f.sampleRate / 1000).toFixed(1).replace(/\.0$/, "") + " kHz";
      var note = f.resampled ? " · resampled by browser" : "";
      return bits + " · " + ch + " · " + f.nseg + " avgs" + note;
    }
    return "";
  }

  function FileRow(props) {
    var f = props.file;
    var isRef = props.isRef;
    var isErr = f.status === "error";
    return h("div", { className: "sc-file-row" + (isRef ? " sc-is-ref" : "") + (isErr ? " sc-is-error" : "") },
      h("div", { className: "sc-swatch", style: { background: f.color } }),
      h("div", { className: "sc-file-main" },
        h("input", {
          className: "sc-file-name-input", value: f.label, title: f.name + " — click to rename",
          spellCheck: false,
          onChange: function (e) { props.onRename(f.id, e.target.value); },
          onClick: function (e) { e.stopPropagation(); },
        }),
        h("div", { className: "sc-file-meta" + (isErr ? " sc-meta-error" : "") }, statusMeta(f))
      ),
      (f.status === "done" && !isErr)
        ? h("button", {
            className: "sc-ref-btn" + (isRef ? " sc-ref-active" : ""),
            onClick: function () { props.onSetRef(f.id); },
            title: "Use this recording as the 0 dB reference",
          }, isRef ? "● reference" : "set reference")
        : null,
      h("button", { className: "sc-remove", onClick: function () { props.onRemove(f.id); }, title: "Remove" }, "×")
    );
  }

  // ============================================================
  // PLOT HELPERS
  // ============================================================
  var plotConfig = { responsive: true, displayModeBar: false };

  function baseLayout() {
    return {
      paper_bgcolor: "#0b0e14",
      plot_bgcolor: "#0f1319",
      font: { family: "IBM Plex Mono, SF Mono, monospace", color: "rgba(255,255,255,0.7)", size: 11 },
      showlegend: true,
      legend: { x: 0, xanchor: "left", y: -0.18, orientation: "h", bgcolor: "rgba(0,0,0,0)", font: { size: 9.5 } },
      hovermode: "x unified",
    };
  }

  function logAxis(title) {
    return {
      title: title, type: "log",
      gridcolor: "rgba(255,255,255,0.06)", linecolor: "rgba(255,255,255,0.1)",
      range: [Math.log10(30), Math.log10(20000)], fixedrange: true,
      tickvals: [30, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000],
      ticktext: ["30", "50", "100", "200", "500", "1k", "2k", "5k", "10k", "20k"],
    };
  }

  // Labels for chart subtitles.
  function chLabel(channel) {
    return channel === "L" ? "Left channel" : channel === "R" ? "Right channel" : "Mean of L and R";
  }
  function smLabel(smoothOct) { return "1/" + Math.round(1 / smoothOct) + "-octave"; }

  // Matplotlib-style layout for the PNG export (mirrors fr_compare.py: white
  // background, plain sans, bold left title + grey subtitle, light grid,
  // #c2c2c2 axes, bottom-left legend, the 30 Hz – 20 kHz log x-axis).
  function mplLayout(kind, meta) {
    var INK = "#191919", INK2 = "#666666", GRIDC = "#e7e7e7", AXC = "#c2c2c2";
    var SANS = "DejaVu Sans, Verdana, Geneva, Arial, sans-serif";
    var title = kind === "diff" ? "Each recording relative to the reference" : "Spectrum of each recording";
    var yTitle = kind === "diff" ? "Level relative to the reference (dB)" : "Level (dB re full scale, per Hz)";
    return {
      paper_bgcolor: "#ffffff", plot_bgcolor: "#ffffff",
      font: { family: SANS, size: 14, color: INK2 },
      margin: { t: 112, r: 44, b: 128, l: 88 },
      showlegend: true,
      legend: { orientation: "h", x: 0, xanchor: "left", y: -0.16, yanchor: "top",
        font: { family: SANS, size: 13, color: INK }, bgcolor: "rgba(0,0,0,0)" },
      hovermode: false,
      annotations: [
        { text: "<b>" + title + "</b>", xref: "paper", yref: "paper", x: 0, xanchor: "left",
          y: 1.14, yanchor: "bottom", showarrow: false, align: "left",
          font: { family: SANS, size: 23, color: INK } },
        { text: meta.sub, xref: "paper", yref: "paper", x: 0, xanchor: "left",
          y: 1.045, yanchor: "bottom", showarrow: false, align: "left",
          font: { family: SANS, size: 13.5, color: INK2 } },
      ],
      xaxis: {
        type: "log", range: [Math.log10(30), Math.log10(20000)],
        title: { text: "Frequency (Hz)", font: { color: INK2 } },
        tickvals: [30, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000],
        ticktext: ["30", "50", "100", "200", "500", "1k", "2k", "5k", "10k", "20k"],
        gridcolor: GRIDC, linecolor: AXC, ticks: "", ticklen: 0, zeroline: false, showline: true,
      },
      yaxis: {
        title: { text: yTitle, font: { color: INK2 } },
        gridcolor: GRIDC, linecolor: AXC, ticks: "", ticklen: 0,
        dtick: kind === "diff" ? 2 : 10,
        zeroline: kind === "diff", zerolinecolor: AXC, showline: true,
      },
    };
  }

  // Render the plot off-screen with the given layout and download it as PNG.
  function exportPng(gd, layout, filename) {
    if (!gd || !window.Plotly) return;
    var data = JSON.parse(JSON.stringify(gd.data));
    data.forEach(function (t) { t.mode = "lines"; if (t.line) { t.line.width = 2; delete t.line.dash; } });
    var W = 1320, H = 688;
    layout = Object.assign({ width: W, height: H }, layout);
    var tmp = document.createElement("div");
    tmp.style.position = "fixed"; tmp.style.left = "-10000px"; tmp.style.top = "0";
    tmp.style.width = W + "px"; tmp.style.height = H + "px";
    document.body.appendChild(tmp);
    window.Plotly.newPlot(tmp, data, layout, { staticPlot: true }).then(function () {
      return window.Plotly.toImage(tmp, { format: "png", width: W, height: H, scale: 2 });
    }).then(function (uri) {
      var a = document.createElement("a");
      a.href = uri; a.download = filename;
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
    }).catch(function () {}).then(function () {
      window.Plotly.purge(tmp);
      if (tmp.parentNode) tmp.parentNode.removeChild(tmp);
    });
  }

  // ============================================================
  // MAIN APP
  // ============================================================
  function App() {
    var filesS = useState([]);
    var files = filesS[0], setFiles = filesS[1];
    var refS = useState(null);
    var refId = refS[0], setRefId = refS[1];
    var chanS = useState("L");
    var channel = chanS[0], setChannel = chanS[1];
    var smoothS = useState(1 / 6);
    var smoothOct = smoothS[0], setSmoothOct = smoothS[1];
    var nloS = useState(500);
    var normLo = nloS[0], setNormLo = nloS[1];
    var nhiS = useState(2000);
    var normHi = nhiS[0], setNormHi = nhiS[1];
    var matchS = useState(true);
    var matchOn = matchS[0], setMatchOn = matchS[1];
    var dragS = useState(false);
    var dragging = dragS[0], setDragging = dragS[1];

    var colS = useState({ spectra: false, diff: false, table: true });
    var collapsed = colS[0], setCollapsed = colS[1];
    function toggle(id) {
      setCollapsed(function (p) { var n = Object.assign({}, p); n[id] = !n[id]; return n; });
    }

    var colorCtr = useRef(0);
    var fileInput = useRef(null);
    var spectraRef = useRef(null);
    var diffRef = useRef(null);

    // ---- add / process files sequentially (bounds memory) ----
    function addFiles(list) {
      var arr = Array.prototype.slice.call(list);
      if (!arr.length) return;
      var items = arr.map(function (file) {
        return { id: uid(), file: file, name: file.name, label: file.name.replace(/\.[^.]+$/, ""),
                 size: file.size, status: "pending",
                 color: PALETTE[(colorCtr.current++) % PALETTE.length] };
      });
      setFiles(function (prev) { return prev.concat(items); });
      var chain = Promise.resolve();
      items.forEach(function (item) {
        chain = chain.then(function () {
          setFiles(function (prev) { return prev.map(function (f) { return f.id === item.id ? Object.assign({}, f, { status: "decoding" }) : f; }); });
          return loadFile(item.file).then(function (decoded) {
            setFiles(function (prev) { return prev.map(function (f) { return f.id === item.id ? Object.assign({}, f, { status: "analyzing", sampleRate: decoded.sampleRate, numChannels: decoded.numChannels }) : f; }); });
            return tick().then(function () { return analyze(decoded); });
          }).then(function (res) {
            setFiles(function (prev) { return prev.map(function (f) { return f.id === item.id ? Object.assign({}, f, res, { status: "done" }) : f; }); });
          }).catch(function (err) {
            var msg = errMsg(err);
            setFiles(function (prev) { return prev.map(function (f) { return f.id === item.id ? Object.assign({}, f, { status: "error", error: msg }) : f; }); });
          });
        });
      });
    }

    function removeFile(id) {
      setFiles(function (prev) { return prev.filter(function (f) { return f.id !== id; }); });
    }

    function renameFile(id, label) {
      setFiles(function (prev) { return prev.map(function (f) { return f.id === id ? Object.assign({}, f, { label: label }) : f; }); });
    }

    // default/repair reference selection
    useEffect(function () {
      var doneFiles = files.filter(function (f) { return f.status === "done"; });
      var refOk = doneFiles.some(function (f) { return f.id === refId; });
      if (!refOk && doneFiles.length) setRefId(doneFiles[0].id);
      if (!doneFiles.length && refId) setRefId(null);
    }, [files, refId]);

    // ---- derived: smoothed power + dB per channel for every done file ----
    var fc = useMemo(function () { return DSP.makeGrid(); }, []);
    var smCache = useRef({}); // keyed by fileId|smoothOct so renaming doesn't recompute
    var analysis = useMemo(function () {
      var done = files.filter(function (f) { return f.status === "done"; });
      var sm = {}, sdb = {};
      done.forEach(function (f) {
        var key = f.id + "|" + smoothOct;
        var c = smCache.current[key];
        if (!c) {
          var l = DSP.smooth(f.fRaw, f.PxxRaw[0], fc, smoothOct);
          var r = DSP.smooth(f.fRaw, f.PxxRaw[1], fc, smoothOct);
          c = { sm: [l, r], sdb: [DSP.spectrumDb(l), DSP.spectrumDb(r)] };
          smCache.current[key] = c;
        }
        sm[f.id] = c.sm;
        sdb[f.id] = c.sdb;
      });
      return { done: done, sm: sm, sdb: sdb };
    }, [files, fc, smoothOct]);

    function pickDb(pair) {
      if (channel === "L") return pair[0];
      if (channel === "R") return pair[1];
      return DSP.meanDb(pair[0], pair[1]);
    }

    function diffCurve(id) {
      var a = analysis.sm[id], b = analysis.sm[refId];
      if (!a || !b) return null;
      var dL = DSP.difference(a[0], b[0], fc, normLo, normHi, matchOn);
      var dR = DSP.difference(a[1], b[1], fc, normLo, normHi, matchOn);
      if (channel === "L") return dL;
      if (channel === "R") return dR;
      return DSP.meanDb(dL, dR);
    }

    // identical legend label in both plots; marks which file is the reference
    function legendName(f) {
      return (f.label || "(unnamed)") + (f.id === refId ? " (ref)" : "");
    }

    // ---- spectra plot ----
    useEffect(function () {
      if (!spectraRef.current || !window.Plotly || collapsed.spectra) return;
      var done = analysis.done;
      if (!done.length) { window.Plotly.purge(spectraRef.current); return; }
      // reference first in the legend, then the rest in load order
      var ordered = done.slice().sort(function (a, b) { return a.id === refId ? -1 : b.id === refId ? 1 : 0; });
      var traces = ordered.map(function (f) {
        return {
          x: Array.prototype.slice.call(fc),
          y: Array.prototype.slice.call(pickDb(analysis.sdb[f.id])),
          name: legendName(f),
          line: { color: f.color, width: 1.8 },
        };
      });
      var layout = Object.assign(baseLayout(), {
        margin: { t: 10, r: 16, b: 70, l: 60 },
        xaxis: logAxis("Frequency (Hz)"),
        yaxis: {
          title: "Level (dB re FS, per Hz)",
          gridcolor: "rgba(255,255,255,0.06)", linecolor: "rgba(255,255,255,0.1)",
          fixedrange: true,
        },
      });
      window.Plotly.react(spectraRef.current, traces, layout, plotConfig);
    }, [analysis, channel, refId, collapsed.spectra, fc]);

    // ---- difference plot ----
    useEffect(function () {
      if (!diffRef.current || !window.Plotly || collapsed.diff) return;
      var done = analysis.done;
      if (done.length < 2 || !analysis.sm[refId]) { window.Plotly.purge(diffRef.current); return; }
      // shared x grid (30 Hz – 20 kHz) so hover and the reference line align
      var xs = [], idx = [];
      for (var k = 0; k < fc.length; k++) {
        if (fc[k] >= 30 && fc[k] <= 20000) { xs.push(fc[k]); idx.push(k); }
      }
      var lo = 0, hi = 0;
      // reference first so the legend order matches the Spectra plot;
      // the reference is a solid line flat at 0 dB in its own colour.
      var ordered = done.slice().sort(function (a, b) { return a.id === refId ? -1 : b.id === refId ? 1 : 0; });
      var traces = ordered.map(function (f) {
        var ys;
        if (f.id === refId) {
          ys = xs.map(function () { return 0; });
        } else {
          var c = diffCurve(f.id);
          ys = idx.map(function (ki) {
            var v = c ? c[ki] : 0;
            if (v < lo) lo = v;
            if (v > hi) hi = v;
            return v;
          });
        }
        return { x: xs, y: ys, name: legendName(f), line: { color: f.color, width: 1.8 } };
      });
      var pad = Math.max(1, (hi - lo) * 0.12);
      var layout = Object.assign(baseLayout(), {
        margin: { t: 10, r: 16, b: 70, l: 60 },
        xaxis: logAxis("Frequency (Hz)"),
        yaxis: {
          title: "Level re reference (dB)",
          gridcolor: "rgba(255,255,255,0.06)", linecolor: "rgba(255,255,255,0.1)",
          zeroline: true, zerolinecolor: "rgba(255,255,255,0.2)",
          range: [lo - pad, hi + pad], fixedrange: true,
        },
      });
      window.Plotly.react(diffRef.current, traces, layout, plotConfig);
    }, [analysis, channel, refId, normLo, normHi, matchOn, collapsed.diff, fc]);

    // ---- difference table ----
    var tableRows = useMemo(function () {
      var others = analysis.done.filter(function (f) { return f.id !== refId; });
      if (!others.length || !analysis.sm[refId]) return null;
      var cols = others.map(function (f) {
        var c = diffCurve(f.id);
        return { name: f.label || "(unnamed)", color: f.color, curve: c };
      });
      var rows = TABLE_HZ.map(function (hz) {
        return { hz: hz, vals: cols.map(function (col) { return DSP.at(col.curve, fc, hz); }) };
      });
      return { cols: cols, rows: rows };
    }, [analysis, channel, refId, normLo, normHi, matchOn, fc]);

    function downloadCsv() {
      var others = analysis.done.filter(function (f) { return f.id !== refId; });
      if (!others.length) return;
      var curves = others.map(function (f) { return { name: f.label || "(unnamed)", curve: diffCurve(f.id) }; });
      var lines = ["Frequency_Hz," + curves.map(function (c) { return '"' + c.name.replace(/"/g, '""') + '"'; }).join(",")];
      for (var k = 0; k < fc.length; k++) {
        var row = [fc[k].toFixed(2)];
        curves.forEach(function (c) { row.push(c.curve[k].toFixed(3)); });
        lines.push(row.join(","));
      }
      var blob = new Blob([lines.join("\n")], { type: "text/csv" });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url; a.download = "spectrum-difference.csv";
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }

    // ---- progress ----
    var busy = files.some(function (f) { return f.status === "decoding" || f.status === "analyzing" || f.status === "pending"; });
    var current = files.filter(function (f) { return f.status === "decoding" || f.status === "analyzing"; })[0];
    var finished = files.filter(function (f) { return f.status === "done" || f.status === "error"; }).length;
    var frac = files.length ? finished / files.length : 0;

    var doneCount = analysis.done.length;
    var refFile = analysis.done.filter(function (f) { return f.id === refId; })[0];

    function fmt(v) { return (v >= 0 ? "+" : "") + v.toFixed(1); }

    return h("div", null,
      h("h2", { className: "sc-title" }, "Spectrum Comparison"),
      h("p", { className: "sc-sub" },
        "Load lossless recordings of the same passage. Each recording's spectrum minus the reference spectrum cancels the part they share, leaving only what differs. The reference is the flat 0 dB line."
      ),

      // === INPUTS ===
      h("div", { className: "sc-inputs" },
        h("div", { className: "sc-inputs-title" }, "Files"),
        h("div", {
          className: "sc-dropzone" + (dragging ? " sc-drag" : ""),
          onClick: function () { fileInput.current && fileInput.current.click(); },
          onDragOver: function (e) { e.preventDefault(); setDragging(true); },
          onDragLeave: function () { setDragging(false); },
          onDrop: function (e) { e.preventDefault(); setDragging(false); addFiles(e.dataTransfer.files); },
        },
          h("div", { className: "sc-dropzone-main" }, "Drop audio files here, or click to choose"),
          h("div", { className: "sc-dropzone-sub" }, "WAV · FLAC · AIFF")
        ),
        h("input", {
          ref: fileInput, type: "file", multiple: true,
          accept: ".wav,.flac,.aiff,.aif,.aifc,audio/wav,audio/x-wav,audio/flac,audio/x-flac,audio/aiff,audio/x-aiff",
          className: "sc-hidden-file",
          onChange: function (e) { addFiles(e.target.files); e.target.value = ""; },
        }),

        files.length ? h("div", { className: "sc-file-list" },
          files.map(function (f) {
            return h(FileRow, { key: f.id, file: f, isRef: f.id === refId, onSetRef: setRefId, onRemove: removeFile, onRename: renameFile });
          })
        ) : null,

        busy ? h("div", { className: "sc-progress-wrap" },
          h("div", { className: "sc-progress-label" },
            current ? ("Analyzing " + current.name + " … (" + finished + "/" + files.length + ")") : ("Working … (" + finished + "/" + files.length + ")")),
          h("div", { className: "sc-progress" }, h("div", { className: "sc-progress-bar", style: { width: Math.round(frac * 100) + "%" } }))
        ) : null,

        // controls
        h("div", { className: "sc-controls" },
          h("div", { className: "sc-control" },
            h("span", { className: "sc-control-label" }, "Channel"),
            h(ToggleGroup, {
              value: channel, onChange: setChannel,
              options: [{ value: "L", label: "Left" }, { value: "R", label: "Right" }, { value: "Mean", label: "Mean" }],
            })
          ),
          h("div", { className: "sc-control" },
            h("span", { className: "sc-control-label" }, "Smoothing"),
            h(ToggleGroup, {
              value: smoothOct, onChange: setSmoothOct,
              options: [{ value: 1 / 3, label: "1/3 oct" }, { value: 1 / 6, label: "1/6 oct" }, { value: 1 / 12, label: "1/12 oct" }],
            })
          ),
          h("div", { className: "sc-control-break" }),
          h("div", { className: "sc-control" },
            h("span", { className: "sc-control-label" }, "Level match"),
            h(Switch, { value: matchOn, onChange: setMatchOn })
          ),
          h("div", { className: "sc-control", style: { opacity: matchOn ? 1 : 0.4 } },
            h("span", { className: "sc-control-label" }, "Match band"),
            h("input", { type: "number", className: "sc-num", value: normLo, min: 20, step: 50, disabled: !matchOn,
              onChange: function (e) { var v = parseFloat(e.target.value); if (!isNaN(v)) setNormLo(v); } }),
            h("span", { className: "sc-control-label" }, "–"),
            h("input", { type: "number", className: "sc-num", value: normHi, min: 20, step: 50, disabled: !matchOn,
              onChange: function (e) { var v = parseFloat(e.target.value); if (!isNaN(v)) setNormHi(v); } }),
            h("span", { className: "sc-control-label" }, "Hz")
          )
        ),
        h("div", { className: "sc-hint" },
          "Welch average spectrum (32768-sample Hann segments, 50% overlap), smoothed, then differenced against the reference. With Level match on, each curve is shifted to average 0 dB across the match band; off, the true levels are kept."
        )
      ),

      // === OUTPUTS ===
      h("div", { className: "sc-outputs" },
        h(Panel, { title: "Difference vs reference", color: "#00e5ff", collapsed: collapsed.diff, onToggle: function () { toggle("diff"); } },
          (doneCount >= 2)
            ? [
                h("div", { key: "plot", ref: diffRef, className: "sc-plot" }),
                h("button", { key: "dl", className: "sc-csv-btn", onClick: function () {
                  var sub = chLabel(channel) + ". " + (refFile ? refFile.label : "reference") + " is the flat line at 0 dB. " + smLabel(smoothOct) + " smoothed, " + (matchOn ? ("0 dB over " + normLo + "–" + normHi + " Hz") : "no level matching");
                  exportPng(diffRef.current, mplLayout("diff", { sub: sub }), "spectrum-difference.png");
                } }, "Download PNG")
              ]
            : h("div", { className: "sc-empty" }, doneCount === 1 ? "Add at least one more recording to compare against the reference." : "Load recordings and pick a reference.")
        ),
        h(Panel, { title: "Spectra", color: "#38bdf8", collapsed: collapsed.spectra, onToggle: function () { toggle("spectra"); } },
          doneCount
            ? [
                h("div", { key: "plot", ref: spectraRef, className: "sc-plot" }),
                h("button", { key: "dl", className: "sc-csv-btn", onClick: function () {
                  var sub = chLabel(channel) + ". Welch average spectrum (32768-sample Hann), " + smLabel(smoothOct) + " smoothed, levels as recorded";
                  exportPng(spectraRef.current, mplLayout("spectra", { sub: sub }), "spectra.png");
                } }, "Download PNG")
              ]
            : h("div", { className: "sc-empty" }, "Load one or more recordings to see their average spectra.")
        ),
        h(Panel, { title: "Difference table", color: "#a855f7", collapsed: collapsed.table, onToggle: function () { toggle("table"); } },
          (tableRows && refFile)
            ? h("div", null,
                h("div", { className: "sc-table-wrap" },
                  h("table", { className: "sc-table" },
                    h("thead", null, h("tr", null,
                      [h("th", { key: "hz" }, "Hz")].concat(tableRows.cols.map(function (col, i) {
                        return h("th", { key: i, style: { color: col.color } }, col.name);
                      }))
                    )),
                    h("tbody", null, tableRows.rows.map(function (row) {
                      return h("tr", { key: row.hz },
                        [h("td", { key: "hz" }, row.hz >= 1000 ? (row.hz / 1000) + "k" : String(row.hz))].concat(
                          row.vals.map(function (v, i) { return h("td", { key: i }, fmt(v)); })
                        )
                      );
                    }))
                  )
                ),
                h("div", { style: { fontSize: "10px", color: "rgba(255,255,255,0.35)", marginTop: "8px" } },
                  "dB relative to " + refFile.label + ", " + (channel === "Mean" ? "mean of L/R" : channel + " channel") + ", " + (matchOn ? ("0 dB over " + normLo + "–" + normHi + " Hz") : "no level matching")),
                h("button", { className: "sc-csv-btn", onClick: downloadCsv }, "Download CSV (full grid)")
              )
            : h("div", { className: "sc-empty" }, "Load recordings and pick a reference to see the difference table.")
        )
      )
    );
  }

  var root = document.getElementById("spectrum-compare");
  if (root) ReactDOM.createRoot(root).render(h(App));
})();
