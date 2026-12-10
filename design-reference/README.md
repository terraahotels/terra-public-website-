# Terraa Hotels — Final design reference

These are the final design files for the Terraa Hotels website and admin panel: the **final Hero A glass theme** in the brand colours: a floating frosted-glass header, a full-screen hotel slider on the homepage, and centred photo heroes on inner pages. The live, clickable version is on the design canvas:
https://claude.ai/artifact/MDpkU5QDFai6bWNJgerTCT

Each `.dc.html` file is a design source file: HTML with inline styles and a small component script. It describes layout, copy, interactions and states. Treat these files as the visual specification and rebuild them in React, following `../docs/ANTIGRAVITY_BUILD_PROMPT.md`. They don't run on their own outside the canvas.

## Brand palette (from the logo)

| Token | Hex | Use |
|---|---|---|
| Ink (dark sections, menu, footer) | `#0E1A22` | Deep blue-black, from the logo's blue stem |
| Panel dark | `#14232E` | Dark panels, room cards |
| Terraa Crimson (primary buttons, links) | `#A8262C` | From the logo's red bar (hover `#8A1E23`) |
| Marigold Gold (accents on dark, secondary CTAs) | `#E6BE55` | From the logo's yellow arms |
| Antique Gold (eyebrow labels on ivory) | `#7A6334` | From the logo's gold ring |
| Warm Ivory (main background) | `#F4F0E8` | |
| Charcoal (text) | `#24251F` | Muted text `#6B6B63`; lines `#DAD3C4` / `#E6E0D4` |
| WhatsApp green | `#25D366` | WhatsApp buttons only |

Font: **Manrope only**, for headings and body. Headings use weight 600 with letter-spacing −0.02 to −0.025em; body uses 400–500; labels and buttons use 700. No serif or italic display font.

## Files

### pages/ — public website

| File | Route |
|---|---|
| Main | `/`: Hero A hotel slider, then the booking bar in an overlapping white card |
| Hotels | `/hotels` |
| HotelDetail | `/hotels/:slug`: full-screen gallery with categories, keyboard and swipe; section tabs; highlights; rooms with details; grouped amenities; getting there; review scores; book direct; policies |
| Destinations / Destination | `/destinations`, `/destinations/:slug` |
| Offers / Experiences / About | `/offers`, `/experiences`, `/about` |
| Blog / BlogPost | `/blogs`, `/blogs/:slug` |
| Contact / FAQs / Legal / ManageBooking | `/contact`, `/faqs`, `/legal/:slug`, `/manage-booking` |
| Checkout | `/book`: "Request your stay" |
| Confirmation | `/booking/thank-you` |

### components/ — shared

| File | What it is |
|---|---|
| SiteHeader | Floating frosted-glass header bar (Hero A style) with a simple slide-in menu panel |
| SiteFooter | Footer |
| BookingWidget | The one booking form used everywhere: dates, guests, guest details, then email and WhatsApp |
| VideoReviews | Video reviews slider |
| WrittenReviews | Written reviews section |

### admin/ — admin panel

AdminSidebar, AdminDashboard, AdminRequests (booking requests), AdminHotels, AdminReviews, AdminSettings (SMTP, WhatsApp, templates, booking form).

### images/

- `hotel-*.jpg` are the real property photos, cropped from the listing screenshots at low resolution. **Replace them with the full-resolution originals.**
- `mood-*.jpg` are temporary atmosphere images.
- `logo-mark.png` is the supplied logo.

In the build, every photo is uploaded through the admin Media Library.

Values in [brackets] (prices, ratings, review text, room sizes, contact details) are placeholders. They come from the database and admin; never hard-code them.
