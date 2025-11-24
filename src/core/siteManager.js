const UniversalScraper = require("../scrapers/universalScraper");
const db = require("../database/manager");
const logger = require("../utils/logger");

class SiteManager {
  constructor(browser) {
    this.browser = browser;
    this.scraper = new UniversalScraper(browser);
    this.isScrapingActive = false;
  }

  // Site ekle ve hemen scrape et
  async addAndScrapeSite(name, url, type = "movie") {
    try {
      // URL'i normalize et
      const normalizedUrl = this.normalizeUrl(url);

      // Database'e ekle
      const siteId = await db.addSite(name, normalizedUrl, type);

      logger.info(`Site added: ${name} (ID: ${siteId})`);

      // Hemen scrape et (background'da)
      this.scrapeSiteById(siteId).catch((err) => {
        logger.error(`Background scraping failed for site ${siteId}:`, err);
      });

      return {
        success: true,
        siteId,
        message: "Site added, scraping started in background",
      };
    } catch (error) {
      logger.error("Failed to add site:", error);
      throw error;
    }
  }

  // Site'yi ID ile scrape et
  async scrapeSiteById(siteId) {
    if (this.isScrapingActive) {
      throw new Error("Another scraping is in progress");
    }

    this.isScrapingActive = true;

    try {
      const site = await db.getSite(siteId);

      if (!site) {
        throw new Error("Site not found");
      }

      logger.info(`Starting scrape for: ${site.name}`);

      // Status güncelle
      await db.updateSiteStatus(siteId, "scraping");

      // Ana sayfayı scrape et
      const items = await this.scraper.scrapeSite(site.url, site.type);

      let addedCount = 0;
      let updatedCount = 0;
      let errorCount = 0;

      // Her item için detay çek ve kaydet
      for (const item of items.slice(0, 100)) {
        // İlk 100 item
        try {
          // Zaten var mı kontrol et
          const existing = await db.getContentByUrl(item.url);

          if (existing) {
            // Varsa güncelle
            await db.run(
              `
              UPDATE content 
              SET title = ?, poster_url = ?, year = ?, rating = ?, quality = ?,
                  updated_at = CURRENT_TIMESTAMP
              WHERE id = ?
            `,
              [
                item.title,
                item.poster,
                item.year,
                item.rating,
                item.quality,
                existing.id,
              ]
            );
            updatedCount++;
          } else {
            // Yoksa ekle
            // Detay sayfasını scrape et (opsiyonel)
            let details = {};
            try {
              details = await this.scraper.scrapeDetailPage(item.url);
            } catch (e) {
              logger.warn(`Skipping detail scrape for: ${item.title}`);
            }

            await db.addContent(siteId, {
              title: item.title,
              originalTitle: details.title || item.title,
              year: item.year,
              posterUrl: item.poster || details.poster,
              backdropUrl: details.backdrop,
              contentUrl: item.url,
              videoUrl: null,
              rating: item.rating || details.rating,
              genre: details.genre,
              description: details.description,
              duration: details.duration,
              type: site.type,
              quality: item.quality,
              language: "tr",
            });

            addedCount++;
          }

          // Rate limiting (her item arasında 500ms bekle)
          await new Promise((resolve) => setTimeout(resolve, 500));
        } catch (itemError) {
          logger.error(`Failed to process item: ${item.title}`, itemError);
          errorCount++;
        }
      }

      // Status güncelle
      await db.updateSiteStatus(siteId, "active", new Date().toISOString());

      logger.success(
        `Scraping completed: ${addedCount} added, ${updatedCount} updated, ${errorCount} errors`
      );

      return {
        success: true,
        added: addedCount,
        updated: updatedCount,
        errors: errorCount,
        total: items.length,
      };
    } catch (error) {
      // Hata durumunda status güncelle
      await db.updateSiteStatus(siteId, "error");
      logger.error("Scraping failed:", error);
      throw error;
    } finally {
      this.isScrapingActive = false;
    }
  }

  // Tüm siteleri refresh et
  async refreshAllSites() {
    const sites = await db.getSites();
    const results = [];

    for (const site of sites) {
      if (site.status === "active") {
        try {
          const result = await this.scrapeSiteById(site.id);
          results.push({ siteId: site.id, ...result });
        } catch (error) {
          results.push({
            siteId: site.id,
            success: false,
            error: error.message,
          });
        }
      }
    }

    return results;
  }

  normalizeUrl(url) {
    if (!url.startsWith("http")) {
      url = "https://" + url;
    }

    // Sondaki slash'i kaldır
    return url.replace(/\/$/, "");
  }
}

module.exports = SiteManager;
