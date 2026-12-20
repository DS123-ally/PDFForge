# Google Search setup

Deploy the current changes to https://pdfforge.cv before submitting URLs.

1. Add `https://pdfforge.cv/` as a URL-prefix property in Google Search Console.
2. Choose HTML tag verification. Copy only the `content` value into the deployment environment variable `GOOGLE_SITE_VERIFICATION`, redeploy, and click Verify. If the property is already verified, keep the existing verification method.
3. Submit `https://pdfforge.cv/sitemap.xml` in the Sitemaps report.
4. Use URL Inspection to check the homepage and important tool and guide URLs. Confirm that the live URL is accessible and its canonical is the corresponding URL on `https://pdfforge.cv`. Request indexing for a small selection of important pages.
5. Check Page indexing for excluded public pages. Workspace, offline, health, and tool-state pages are intentionally excluded.
6. Record a baseline in Performance > Search results: clicks, impressions, CTR, and average position by page and query. Compare subsequent 28-day periods; account for differences in query mix and low data volume.

Prioritize queries that match the product's actual strengths, such as removing PDF metadata without uploading, browser-based PDF redaction, and masking sensitive information in PDFs. Use Search Console query data to choose the next content improvements. These are topic candidates, not measured keyword-volume claims.

Keep guides accurate, show limitations, and improve instructions when users encounter problems. Share useful guides with relevant communities where permitted and seek editorial mentions from people who have used the tools. Avoid purchased links and bulk link submissions.

Technical changes make discovery and interpretation easier; they do not guarantee indexing or a particular ranking. Search Console verification and sitemap submission also do not provide a ranking boost by themselves.

References:

- https://developers.google.com/search/docs/crawling-indexing/links-crawlable
- https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap
- https://developers.google.com/search/docs/fundamentals/seo-starter-guide
