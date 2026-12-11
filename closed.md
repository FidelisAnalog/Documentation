---
title: "Fidelis Analog is..."
layout: minimal
nav_exclude: true
search_exclude: true
---

<style>
  /* Header and logo sized as on the site's normal pages (a 3.75rem header: 2.25rem logo with 0.75rem
     above and below; from 50rem up, a 2.75rem logo less the header's 1px border, with 0.5rem). The side
     padding follows the content gutter, which the theme narrows below 50rem. */
  #main-header { padding: 0.75rem 1rem; }
  @media (min-width: 50rem) { #main-header { padding: 0.5rem 2rem; } }
  #main-header .search { display: none; }  /* drop the stranded search box */
  .closed-logo { display: inline-block; line-height: 0; vertical-align: top; }  /* top: no gap under the logo */
  .closed-logo img { height: 2.25rem; width: auto; display: block; }
  @media (min-width: 50rem) { .closed-logo img { height: calc(2.75rem - 1px); } }
  .closed-picture img { display: block; width: 100%; height: auto; }
</style>

# Fidelis Analog is...

<picture class="closed-picture">
  <source type="image/webp" sizes="(min-width: 50rem) 800px, 100vw"
          srcset="{{ '/assets/images/Site/faclosed-1280.webp' | relative_url }} 1280w, {{ '/assets/images/Site/faclosed-2048.webp' | relative_url }} 2048w">
  <img src="{{ '/assets/images/Site/faclosed.jpeg' | relative_url }}" width="2048" height="2048"
       alt="A workshop with shelves of records and benches of test equipment. A sign on the wall reads: Closed. Thank you for the music.">
</picture>

<script>
  (function () {
    var header = document.getElementById('main-header');
    if (header && !header.querySelector('.closed-logo')) {
      var a = document.createElement('a');
      a.className = 'closed-logo';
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
