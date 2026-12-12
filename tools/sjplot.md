---
title: "SJPlot"
layout: minimal
nav_exclude: true
search_exclude: true
---

<style>
  .main { max-width: none; }
  body { background: #121212; }            /* match the app's own background color */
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
  .sj-logo { display: inline-block; line-height: 0; vertical-align: top; }  /* top: no gap under the logo */
  .sj-logo img { height: 2.25rem; width: auto; display: block; }
  @media (min-width: 50rem) { .sj-logo img { height: calc(2.75rem - 1px); } }
</style>

<div id="sjplot"></div>

<script src="{{ '/assets/tools/sjplot/sjplot.js' | relative_url }}?v={{ site.time | date: '%s' }}"></script>
<script>
  SJPlot.mount(document.getElementById('sjplot'));
  (function () {
    var header = document.getElementById('main-header');
    if (header && !header.querySelector('.sj-logo')) {
      var a = document.createElement('a');
      a.className = 'sj-logo';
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
