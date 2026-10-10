# Restaurant Lighthouse audit — 2026-10-10

Audited `https://lepetitsaintthomas.com/en` and `https://lepetitsaintthomas.com/` with Chrome DevTools MCP and Lighthouse 13.4.1 / Chrome 155. French requests include `Accept-Language: fr-FR,fr;q=0.9`; the final URL and document language are checked so an English redirect is not recorded as a French result.

The MCP Lighthouse tool reports Accessibility, Best Practices, SEO and Agentic Browsing; its performance trace supplies observed timings. The full Lighthouse CLI additionally reports Performance, using unchanged mobile simulated slow 4G / CPU settings or the standard desktop preset. See the [MCP tool reference](https://github.com/ChromeDevTools/chrome-devtools-mcp/blob/main/docs/tool-reference.md) and [Lighthouse scoring documentation](https://developer.chrome.com/docs/lighthouse/performance/performance-scoring).

| Baseline page | Device | Performance | Accessibility | Best Practices | SEO | LCP |
| --- | --- | --: | --: | --: | --: | --: |
| `/en` | Mobile | 73 | 96 | 100 | 100 | 6.2 s |
| `/` | Mobile | 85 | 96 | 100 | 100 | 4.3 s |
| `/en` | Desktop | 95 | 96 | 100 | 100 | 1.5 s |
| `/` | Desktop | 97 | 96 | 100 | 100 | 1.2 s |

Final localhost preview (two mobile samples per locale; one per desktop):

| Preview page | Device  | Performance | Accessibility | Best Practices | SEO |
| ------------ | ------- | ----------: | ------------: | -------------: | --: |
| `/en`        | Mobile  |       88–94 |            96 |            100 |  92 |
| `/`          | Mobile  |       88–89 |            96 |            100 |  92 |
| `/en`        | Desktop |         100 |            96 |            100 |  92 |
| `/`          | Desktop |          99 |            96 |            100 |  92 |

These are local preview results, with the Docker build sharing the machine; they do not establish deployed scores. The production canonical remains correct and points to the live URL, which causes the localhost SEO deduction. Chrome DevTools MCP also confirms the restored preview's Accessibility 96 and Best Practices 100. Its warm mobile trace with Slow 4G / 4× CPU records LCP 915 ms and CLS 0; this observed timing is separate from Lighthouse's simulated Performance score.

The active public announcement becomes the mobile LCP. It previously arrived through a browser API request after hydration; the desktop headline also started invisible during an entrance animation. Both now render visibly in the first server response. The announcement fetch has a 30-second Next data cache and a bounded, fail-open initial request; the seeded client hook still refreshes on focus/reconnect.

The decorative 2.2 MB video previously competed with initial content. A responsive optimized poster now paints first, and the original video starts after critical assets load. Reduced motion and Save-Data retain the poster. Booking photographs now use responsive Next images, including the confirmation state. The Docker runner retains Next's image configuration and negotiates AVIF/WebP.

Animation features, the date picker and consent UI load separately. The homepage and dedicated booking pages retain their complete server-rendered forms; the calendar loads when opened. Production uses Webpack; client translation payloads contain only client namespaces. Latin Goudy and Barlow 300/400/500/600 preload together to avoid a CSS-to-font waterfall and late font swaps; Barlow 700 loads on demand.

Accessibility failures include rust/cream and footer text contrast, plus locale labels whose accessible names omitted their visible FR/EN text. The locale accessible names are corrected. The owner explicitly requested preserving all original styling and accepted a lower Accessibility score, so brand colors, opacity, typography and consent control dimensions remain unchanged. Cookie preferences await shared initialization, including returning visitors with existing consent, and retain the library's bot handling and analytics consent callbacks.

Pre-release validation: all 21 restaurant tests, shared-library typechecks, the production build and workspace formatting/lint checks. Browser checks cover the playing video, announcement dismissal, locale switching, navigation, the lazy calendar, disabled dates, Sunday lunch-only slots, local booking confirmation and consent controls. Form submissions use a local disposable API fixture and never send customer mail.

Local Performance varies with the ordering of async framework scripts and the first paint: an English mobile run reached 100, while repeated warm-localhost simulations included those scripts in their LCP dependency graph and scored lower. The traces contain one early announcement LCP candidate and no late SWR repaint. Best Practices passes at 100. The final styled preview reports Accessibility 96; contrast failures remain by owner choice. Lighthouse CLI reports SEO 92 on localhost because its production canonical points to the corresponding production hreflang URL; retain that canonical and verify SEO again on the actual origin. Publication must be followed by repeated audits of the actual HTTPS origin before claiming the performance target is met.

The baseline MCP trace reports CrUX p75 CLS 0.27, LCP 1.97 s and INP 123 ms for the French URL. Field data is an aggregate of real visits; a successful lab audit does not establish an immediate improvement in that historical data.

Raw reports and browser evidence are retained in the task's ignored `.local/lighthouse/2026-10-10/` directory. Re-run the full CLI with fresh Chrome profiles, both URLs and both devices; repeat mobile runs and retain every result rather than selecting the best run.

Publication status: implementation is in [PR #65](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/pull/65). GitHub did not start the [CI jobs](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/actions/runs/38074977425) or [Audit job](https://github.com/Le-Petit-Saint-Thomas/lepetitsaintthomas/actions/runs/38074977423), citing failed recent account payments or an Actions spending limit. The required CI gate remains in place; the PR is unmerged and production is unchanged. Restore Actions access, rerun the checks, then qualify the actual deployed HTTPS URLs before reporting the performance target as achieved.
