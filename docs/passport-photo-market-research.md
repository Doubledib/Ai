# US passport photo apps: market research and teardown

Research date: December 2026. Sources: web search results summarising the official State Department pages and competitor sites. Direct page fetches were blocked from the research environment, so prices and features come from search summaries and third-party reviews. Check before quoting.

## 1. The official spec (what every product has to hit)

| Rule | Value | Notes |
|---|---|---|
| Size | 2 × 2 in (51 × 51 mm), color | |
| Head height | 1 – 1⅜ in (25–35 mm), chin to top of hair | The composition template gives this as **50–69%** of image height |
| Eye height | 1⅛ – 1⅜ in (28–35 mm) from the bottom | Template gives **56–69%** of image height |
| Background | Plain white or off-white, no shadows, texture or objects | |
| Face | Full face, facing the camera, neutral expression or natural smile, both eyes open | |
| Glasses | Not allowed since Nov 1, 2016; a signed doctor's note is needed if you can't remove them | |
| Head covering | Religious or medical only, with a signed statement; face fully visible | |
| Age | Taken within the last 6 months | |
| Print | Photo-quality paper; must not be digitally altered | |
| Digital (online renewal) | JPG, PNG, HEIC or HEIF, **54 KB – 10 MB**, square | Official upload page. The 600×600 to 1200×1200 px range is widely repeated by vendors but not confirmed as current on the official page. |
| Don't confuse | The 600×600 px / 240 KB limit belongs to the **Diversity Visa** program, not passports | A known source of failed uploads |

The State Department also says photos should be unedited (no filters) and that standing too close or too far makes the head the wrong size.

### Most common rejection causes (secondary sources, no official statistics)
1. Filters, beauty mode or AI editing
2. Background not white, or a shadow on it
3. Head outside the 1 – 1⅜ in range (camera too close or too far)
4. Glasses left on
5. Wrong file format or size for the digital upload
6. Uneven lighting, shadows on the face, glare
7. Low resolution or blur

## 2. Competitors

| Product | Model | Price (USD, approx.) | Notable |
|---|---|---|---|
| **Passport Photo Online** (passport-photo.online) | AI processing + optional human review, web + apps | ~$16.95 digital, ~$19.95 printed & shipped (earlier listings $13.95/$16.95) | Refund plus an equal bonus if rejected (marketed as a "200% guarantee"); AI centers the face, fixes the background, sizes it |
| **PhotoAiD** (photoaid.com) | iOS/Android apps + web, AI + expert review "in real time" | ~$13.95–$21.99 reported, no free tier | Highest-rated in several roundups; reportedly added an "AI-safe mode" that turns editing off |
| **Visafoto** | Web only, no app | Paid per photo | 100% refund if rejected; reviewers say approval can be slow |
| **Persofoto** | Free web cropper + paid service | Free download; paid ~£7.95 for verified, retouched, 6 prints mailed | Free tier can't fix a background that isn't already compliant |
| **IDPhotoDIY** | Free web tool | Free digital; paid prints | Choose the country template, crop, download a print sheet |
| **123PassportPhoto** | Free web tool | Free | Crop and format; output suitable for 600 dpi printing |
| **Smartphone ID / Photo booth-style apps** | Apps | $5–15 | Guided capture on the phone |
| **CVS** | In store | ~$16.99–17.99 for 2 prints; digital copy +$3.99 | |
| **Walgreens** | In store | ~$16.99 for 2 prints | Digital copy on USB extra |
| **Walmart** | In store | ~$7.44–7.64 for 2 prints | Not every store offers it |
| **DIY 4 × 6 print** | Print a template at any photo counter | ~$0.16–0.40 per 4 × 6 print | Free web tools all depend on this trick |

### What the market looks like
- **Two tiers.** Free DIY croppers (Persofoto, IDPhotoDIY, 123PassportPhoto) only crop; paid AI services ($14–22) add background removal, compliance checks, human review and a refund guarantee.
- **The free tools' gap** is background replacement and real checks. A user with a beige wall gets nothing from them.
- **The paid tools' moat** is the guarantee and the human reviewer, not the algorithm. The algorithm is commodity (face landmarks + segmentation).
- **Privacy is a weak spot everywhere.** All the AI services upload your face to their servers.
- **Pharmacies cost $17+ for something a 30¢ print does.**

## 3. Reverse-engineered pipeline (what they all do)

1. **Capture or upload.** Guided capture tips: distance about 4 ft, eye level, light from the front, no glasses.
2. **Face landmarks.** Detect eyes, chin, face width; compute roll from the eye line.
3. **Top of head.** Landmark meshes stop at the hairline, so the crown comes from the person/hair segmentation mask (or a ratio estimate).
4. **Crop math.** Rotate to level the eyes; scale so chin-to-crown is about 60% of the frame (middle of 50–69%); place the eyes about 62% up from the bottom (middle of 56–69%); center the face horizontally.
5. **Background.** Person segmentation, soft edge, composite onto white.
6. **Checks.** Head size, eye height, centering, tilt, facing camera, eyes open, mouth closed, background brightness and uniformity, lighting balance across the face, exposure, resolution.
7. **Export.** Digital square JPEG (600–1200 px) within the 54 KB–10 MB window; a 4 × 6 in print sheet at 300 DPI (1800 × 1200 px) with 2 or 6 photos and cut lines.
8. **Paid extra:** human review and a guarantee.

## 4. What this app does (passport-photo/)

| Step | Implementation |
|---|---|
| Capture | `<input type=file capture=user>` opens the phone camera; or pick from the library. EXIF orientation applied. |
| Landmarks | MediaPipe Face Landmarker (478 points + blendshapes), on device |
| Crown | Walks up the face axis through the MediaPipe selfie segmentation mask; ratio fallback (1.22 × brow-to-chin) |
| Crop | Head 64%, top of hair 9% from the top, eyes kept within 58–66% from the bottom (matches a paid tool's output), auto-level |
| Manual | Drag, pinch, two-finger twist, arrow-button nudges, straighten slider, brightness and contrast |
| Background | Optional white replacement. The model mask is only a trimap; edge pixels are solved from local wall and hair colors (I = aF + (1-a)B) and the wall tint is removed, giving a sharp edge with no halo. Falls back to the model mask where the wall is busy. |
| Checks | 13 live automatic checks with inch and % readouts, plus 6 self-confirm items (glasses, hat, headphones, 6 months, filters, uniform) |
| Export | 1200 or 600 px JPEG, quality raised until it's over 54 KB, JFIF density set so it prints at exactly 2 in; 4 × 6 sheet at 300 DPI with 2 or 6 photos |
| Privacy | Nothing is uploaded; all processing happens in the browser |
| Price | Free |

### Possible next steps
- Human review or a paid guarantee tier, where competitors make their money
- Live camera preview with an oval overlay and a "hold still" auto-shutter (needs camera access outside the artifact sandbox)
- Templates for other countries (UK 35 × 45 mm, Schengen, India, China visa) and the 600 × 600 / 240 KB DV lottery spec
- Shadow detection on the background, and glasses detection with a small classifier
- PDF output for letter-size home printing

## Sources
- [travel.state.gov passport photos](https://travel.state.gov/content/travel/en/passports/how-apply/photos.html)
- [travel.state.gov upload a digital photo](https://travel.state.gov/en/passports/renew-replace/online/upload-digital-photo.html)
- [Photo composition template](https://travel.state.gov/content/travel/en/us-visas/visa-information-resources/photos/photo-composition-template.html)
- [PhotoGov: digital passport photo requirements](https://photogov.net/knowledge/requirements/digital-passport-photo/)
- [PhotoGov: US passport photo cost](https://photogov.net/knowledge/guides/us-passport-photo-cost/)
- [passport-photo.online](https://passport-photo.online/) and [how it works](https://passport-photo.online/en-us/how-it-works)
- [PhotoAiD: Visafoto vs PhotoAiD](https://photoaid.com/blog/visafoto-vs-photoiad/)
- [PhotoAiD: best free passport photo apps](https://photoaid.com/en-gb/blog/best-free-passport-photo-apps/)
- [iTechGuides: Persofoto review](https://www.itechguides.com/products/persofoto/)
- [Passport Photo Online: free passport photo tools](https://passport-photo.online/blog/free-passport-photo-tools/)
- [Passport Photo Snap: Walmart passport photo cost](https://www.passportphotosnap.com/guides/walmart-passport-photo)
- [Passport Photo Snap: CVS pricing](https://www.passportphotosnap.com/guides/cvs-passport-photo)
- [Cutout.pro: passport photo rejected, top 12 reasons](https://www.cutout.pro/learn/blog-passport-photo-rejected-fixes/)
- [PhotoAiD: most common rejection reasons](https://photoaid.com/blog/most-common-rejection-reasons-for-id-photos/)
