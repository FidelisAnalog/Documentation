---
title: SL-P50
parent: Tools
nav_order: 7
layout: minimal
---

<style>
  .main { max-width: none; }
  body { background: #000; }
  #main-header { min-height: 3rem; background: url('{{ site.logo | relative_url }}') left center / auto 2.5rem no-repeat; }
  #main-header .search { display: none; }
</style>

<link rel="stylesheet" href="{{ '/assets/tools/sl-p50p.css' | relative_url }}">

<div id="slp50p"></div>

<script src="{{ '/assets/tools/sl-p50p.js' | relative_url }}"></script>
<script>SLP50P.mount(document.getElementById('slp50p'));</script>
