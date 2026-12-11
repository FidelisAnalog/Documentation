---
title: SL-P50
parent: Tools
nav_order: 7
layout: minimal
---

<style>
  .main { max-width: none; }
  body { background: #16181b; }            /* match the player's own background color */
  /* Header and logo sized as on the site's normal pages (a 3.75rem header: 2.25rem logo with 0.75rem
     above and below; from 50rem up, a 2.75rem logo less the header's 1px border, with 0.5rem). The side
     padding follows the content gutter, which the theme narrows below 50rem. */
  #main-header { padding: 0.75rem 1rem; }
  @media (min-width: 50rem) { #main-header { padding: 0.5rem 2rem; } }
  /* From 66.5rem the normal pages' logo sits 1px further left (the sidebar's border pushes it). Match
     that, and move the page's content with it so the two stay lined up. Past about 83rem the normal
     pages' logo starts moving toward the centre; this page does not follow it. */
  @media (min-width: 66.5rem) { #main-header, .main-content-wrap { padding-left: calc(2rem - 1px); } }
  #main-header .search { display: none; }  /* drop the stranded search box */
  .slp-logo { display: inline-block; line-height: 0; vertical-align: top; }  /* top: no gap under the logo */
  .slp-logo img { height: 2.25rem; width: auto; display: block; }
  @media (min-width: 50rem) { .slp-logo img { height: calc(2.75rem - 1px); } }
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
