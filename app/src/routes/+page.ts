// The landing page is prerendered as an empty shell so `/` is a real `index.html` served with
// 200 (GitHub Pages would otherwise answer every visit to the home page through the 404.html
// fallback). It still renders in the browser, like every other route.
export const prerender = true;
