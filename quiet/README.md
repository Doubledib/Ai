# Quiet

Social media without the algorithm, in Safari on iPhone.

- `index.html`: the launcher. Search or jump to a following-only page.
- `quiet.user.js`: the filter. Runs inside Safari through the free Userscripts app.

## Set up

1. GitHub Pages publishes this folder from the `claude/happy-rubin-j9y74z` branch. Keep that branch.
2. On the iPhone, open https://doubledib.github.io/Ai/quiet/ in Safari and follow the steps it shows.
3. Share → Add to Home Screen, with **Open as Web App off**. Extensions need Safari itself.
4. Delete the Instagram, YouTube, Reddit and other apps. While installed, they can take over the links.

If the files live anywhere other than `doubledib.github.io/Ai/quiet/`, change the
`github.io` addresses at the top of `quiet.user.js`.

## When something slips through

These sites change their pages without notice. The rules for each one are in `SITES` in
`quiet.user.js`. After an edit, raise both `@version` and `VERSION`; the launcher then
offers the new version. Labels such as "Suggested for you" are matched in English.

## What each site does

| Site | Home becomes | Removed |
|---|---|---|
| Instagram | Stories, with a switch to the Following feed | Reels, ads (feed and stories), suggested posts and people, Explore grid. Ends at "You're all caught up" |
| YouTube | Subscriptions | Shorts, related videos, end screens, autoplay |
| Reddit | Newest from your communities | Popular, All, Explore, recommendations, ads |
| LinkedIn | Feed, filtered | Suggested, promoted, "X likes this", people you don't follow |
| X | Following tab | For You, trends, ads |
| Facebook | Latest feed | Reels, Watch |
| TikTok | Closed | Everything except a video someone sends you |
