---
title: SL-P50
parent: Tools
nav_order: 7
layout: minimal
---

<style>
  .main { max-width: none; }
  body { background: #16181b; }            /* match the player's own background color */
  /* align the logo with the content gutter, which the theme narrows below 50rem */
  #main-header { padding: 0.8rem 1rem; }
  @media (min-width: 50rem) { #main-header { padding: 0.8rem 2rem; } }
  #main-header .search { display: none; }  /* drop the stranded search box */
  .slp-logo { display: inline-block; line-height: 0; }
  .slp-logo img { height: 2.5rem; width: auto; display: block; }
</style>

<link rel="stylesheet" href="{{ '/assets/tools/sl-p50p.css' | relative_url }}?v={{ site.time | date: '%s' }}">

<div id="slp50p"></div>

<script src="{{ '/assets/tools/sl-p50p.js' | relative_url }}?v={{ site.time | date: '%s' }}"></script>
<script>
  SLP50P.mount(document.getElementById('slp50p'));
  (function () {
    var header = document.getElementById('main-header');
    if (header && !header.querySelector('.slp-logo')) {
      var a = document.createElement('a');
      a.className = 'slp-logo';
      a.href = '{{ "/" | relative_url }}';
      a.setAttribute('aria-label', 'myhi.fi home');
      var img = document.createElement('img');
      img.src = '{{ site.logo | relative_url }}';
      img.alt = 'myhi.fi';
      a.appendChild(img);
      header.insertBefore(a, header.firstChild);
    }
  })();
</script>
