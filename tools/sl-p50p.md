---
title: SL-P50P Virtual Player
parent: Tools
nav_order: 7
layout: minimal
---

<!-- Full-width, no-nav page. `minimal` drops the Just the Docs sidebar (nav_enabled: false);
     lifting .main's 50rem cap lets the mount exceed the player's ~1050px container-query
     breakpoint so the bench cards lay out in two columns, as in the standalone build. -->
<style>
  .main { max-width: none; }
</style>

<link rel="stylesheet" href="{{ '/assets/tools/sl-p50p.css' | relative_url }}">

<div id="slp50p"></div>

<script src="{{ '/assets/tools/sl-p50p.js' | relative_url }}"></script>
<script>SLP50P.mount(document.getElementById('slp50p'));</script>
