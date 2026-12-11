---
title: "Wow & Flutter"
parent: Tools
nav_order: 9
layout: minimal
---

<style>
  .main { max-width: none; }
  body { background: #121212; }            /* match the app's own background color */
  /* align the logo with the content gutter, which the theme narrows below 50rem */
  #main-header { padding: 0.8rem 1rem; }
  @media (min-width: 50rem) { #main-header { padding: 0.8rem 2rem; } }
  #main-header .search { display: none; }  /* drop the stranded search box */
  .wf-logo { display: inline-block; line-height: 0; }
  .wf-logo img { height: 2.5rem; width: auto; display: block; }
</style>

<div id="wow-flutter"></div>

<script src="{{ '/assets/tools/wow-flutter/wow-flutter.js' | relative_url }}?v={{ site.time | date: '%s' }}"></script>
<script>
  WowFlutter.mount(document.getElementById('wow-flutter'));
  (function () {
    var header = document.getElementById('main-header');
    if (header && !header.querySelector('.wf-logo')) {
      var a = document.createElement('a');
      a.className = 'wf-logo';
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
