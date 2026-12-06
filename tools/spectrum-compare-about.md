---
title: About the Spectrum Comparison tool
nav_exclude: true
---

# About the Spectrum Comparison tool

[← Back to the tool]({{ '/tools/spectrum-compare' | relative_url }})

This tool compares the long-term average spectra of several recordings of the **same** passage. It does not measure the absolute response of any one piece of equipment — it shows the *difference* between the spectra.

---

## The idea

Each recording's long-term average power spectrum is computed. Subtracting the reference spectrum from another cancels the part common to both — present because the recordings share the same passage — and leaves only the residual that differs between them. The subtracted spectrum is the reference, at 0 dB.

This only works where the source content is identical in both recordings — two plays of the same file, or two plays of the same record. If you compare a vinyl rip against the digital master, any difference between the vinyl cut and the master stays in the curve too.

---

## What you load

Drop in two or more recordings of the same passage. Pick one as the reference with **set reference**; every other recording is then plotted as its difference from that one. Switch the reference at any time to re-base all the curves.

Each recording takes the colour shown by its name in the list — the same colour it has in both plots. Click a name to rename it; the new label is used in the legends, the table, the CSV and the downloaded images.

### Formats — lossless only

**WAV, FLAC and AIFF** are accepted. Lossy formats (MP3, AAC, Ogg/Opus, WMA) are **rejected**: a lossy codec has already altered the spectrum, and decoding it would add further changes, so a comparison would be measuring the codec rather than the recording.

The samples are never resampled. WAV and AIFF are read straight from their PCM bytes. FLAC is decoded at its own native sample rate, so the decoded samples equal the original. Recordings at different sample rates can still be compared — every spectrum is smoothed onto the same frequency grid.

---

## The method

### 1. Spectrum

For each recording and each channel, a long-term average power spectrum is computed by Welch's method: the file is cut into 32768-sample segments (0.74 s at 44.1 kHz, ~1.35 Hz spacing), each windowed with a Hann window with 50 % overlap, and the segment spectra are averaged. A 165 s file gives about 440 averages, which makes the average spectrum very stable.

### 2. Smoothing

The spectrum is smoothed to 1/6 octave: on a 1/24-octave grid starting at 20 Hz, each point is the mean power in a window 1/6 octave wide centred on that point. Narrower smoothing (1/12 octave) shows more detail; wider (1/3 octave) is smoother. At the very bottom end the smoothing window holds only a few spectrum points, so those low-frequency values are less well averaged.

### 3. Difference

For each non-reference recording, the tool plots its smoothed spectrum minus the reference's, in dB: 10 · log₁₀(P / P_reference).

### 4. Level matching

The recordings are usually made at slightly different levels, so each difference curve is shifted up or down **as a whole** until it averages 0 dB over the match band (500 Hz – 2 kHz by default). This moves the curve without changing its shape. Set the band to a region where you expect the recordings to agree.

Turn **Level match off** to keep the recordings' true levels — useful when they are already matched, or matched in a particular way you don't want the tool to disturb. With matching off the reference still sits at 0 dB and every other curve shows its real level relative to it.

---

## The panels

The Difference and Spectra plots share a single legend — the same recordings in the same order and the same colours — so a curve can be followed between the two. Each plot has a **Download PNG** button that saves the chart on a white background.

### Difference vs reference

Each recording minus the reference, level-matched. The reference is a flat line at 0 dB, drawn in its own colour like every other recording. A curve above 0 dB means that recording has more energy there than the reference; below means less.

### Spectra

The average spectrum of each recording, at the levels as recorded, 1/6-octave smoothed. This is step 2 with no level matching — mostly the shape of the source content, common to all the recordings.

### Difference table

The difference in dB at standard frequencies, for each non-reference recording. **Download CSV** writes the full 1/24-octave grid for every curve.

---

## Channel

The charts and table can show the **Left** or **Right** channel, or the **Mean** of the two (the two channels' dB curves averaged). Mono files are treated as having both channels identical.

---

## Limits

- A curve is the difference between two recordings. It is not the absolute response of any one component.
- Only the part identical in both spectra cancels; any real difference between the recordings (e.g. a vinyl cut vs the master) stays in the curve.
- A spectrum counts all the energy at each frequency — frequency response, distortion products and noise are not separated.
- The low-frequency end of each curve is less well averaged because the smoothing window holds only a few spectrum points there.

---

## Method reference

The method and its validation (including a time-aligned transfer-function and coherence check on recordings that come from the same source file) are described in the `browncat117` analysis that this tool is built from. The in-browser engine was verified against that reference implementation and reproduces its published difference table to within rounding.
