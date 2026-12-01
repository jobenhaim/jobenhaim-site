# jobenhaim.com

A static site with no build step: `index.html`, `style.css`, `main.js`, and `projects.js`.

## Add or change a video
1. Upload the video to Vimeo.
2. Open `projects.js` and add an entry with the Vimeo number from the URL. Set `thumb: ""` and the site loads the thumbnail itself.
3. The order of entries in that file is the order on the site.

## Profile photo
Save a portrait as `assets/profile.png`. If the file isn't there, the About section hides the photo.

## Preview locally
```
cd ~/Desktop/JO/jobenhaim-site && python3 -m http.server 5174
```
Then open http://localhost:5174.

## Deploy (Netlify, free)
1. Go to app.netlify.com/drop and drag this folder onto the page.
2. In Site settings → Domain management, add `jobenhaim.com` and `www.jobenhaim.com`.
3. At your domain registrar, update the DNS records to the ones Netlify shows. Remove the old Lovable records first.
