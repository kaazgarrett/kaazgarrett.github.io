# Kaaz Garrett portfolio

A static portfolio with Home, Connect, Create, Deliver, Media, Rolodex, and Contact pages. The site uses HTML, CSS, and JavaScript with no build step or package dependencies.

## Preview

Run `python3 -m http.server 8000` from this folder and open <http://localhost:8000>.

## Content

- The home page follows the supplied design reference. Its portrait comes from the original portfolio assets. The mosaic preview, ornamental marks, and botanical detail come from the design reference.
- The public CV is `assets/Kaaz-Garrett-CV.pdf`. Replace that file to update the CV across the site.
- `media.html` indexes publications, articles, interviews, and appearances from the CV. The home page features three of those items.
- `/rolodex/` contains the native Project Rolodex questionnaire. The submission endpoint, counter, and email setup are in [Rolodex setup](rolodex/automation/README.md).

## Deployment

GitHub Pages serves the root of the `main` branch at <https://kaazgarrett.com/>.
