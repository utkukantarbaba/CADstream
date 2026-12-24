# Herkese açık site (saklandı)

CadOn 24 Aralık 2026'da X-SHARC takımına özel oldu. O güne kadarki tanıtım sayfası, canlı demo,
Pricing ve About sayfaları, görselleri ve videosu `ca2669b` commit'inde duruyor.

Yalnızca sayfaları geri getirmek için:

```bash
git checkout ca2669b -- public/screens public/video src/components/{Landing,HeroTabs,LandingCta,TeamDemo,DemoTeamBadge,RevealOnScroll}.tsx \
  src/components/screens.ts src/app/{page.tsx,globals.css,sitemap.ts,robots.ts,layout.tsx} src/app/{demo,pricing,about} src/app/api/demo \
  src/components/{TopBar,SiteFooter}.tsx src/lib/site.ts next.config.ts
```

Ardından `src/lib/site.ts` içine `TEAM_NAME`, `TEAM_NUMBER` ve `SITE_TEAM_SLUG` geri eklenir
(giriş ekranı ve sunucu kullanıyor).

Kaydı da herkese açmak ayrı bir iştir: `src/lib/migrate.ts` v17 yeni bir adımla geri alınır,
`src/lib/site-team.ts` denetimi ve kayıt formundaki davet kodu kaldırılır. Eski hesaplar ve projeler silinmedi.
