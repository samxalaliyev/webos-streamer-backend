const cheerio = require("cheerio");
const logger = require("../utils/logger");

class SiteScraper {
  constructor(browser) {
    this.browser = browser;
  }

  // Örnek: HDFilmCehennemi scraper
  async scrapeHDFilmCehennemi(action = "home", params = {}) {
    const baseUrl = "https://hdfilmcehennemi.de"; // Örnek, gerçek URL'i kullanın

    switch (action) {
      case "home":
        return await this.getHomePage(baseUrl);
      case "search":
        return await this.searchMovies(baseUrl, params.query);
      case "category":
        return await this.getCategory(baseUrl, params.category);
      default:
        throw new Error("Unknown action");
    }
  }

  async getHomePage(baseUrl) {
    const page = await this.browser.newPage();

    try {
      await page.goto(baseUrl, { waitUntil: "networkidle", timeout: 30000 });

      const html = await page.content();
      const $ = cheerio.load(html);

      const movies = [];

      // Film kartlarını bul (her sitenin HTML yapısı farklı!)
      $(".movie-item").each((i, elem) => {
        const title = $(elem).find(".movie-title").text().trim();
        const poster = $(elem).find("img").attr("src");
        const url = $(elem).find("a").attr("href");
        const year = $(elem).find(".year").text().trim();
        const rating = $(elem).find(".rating").text().trim();

        if (title && url) {
          movies.push({
            title,
            poster: poster?.startsWith("http") ? poster : baseUrl + poster,
            url: url?.startsWith("http") ? url : baseUrl + url,
            year,
            rating: parseFloat(rating) || null,
          });
        }
      });

      logger.info(`Scraped ${movies.length} movies from home page`);

      return {
        success: true,
        data: movies,
        source: "hdfilmcehennemi",
      };
    } catch (error) {
      logger.error("Error scraping home page:", error);
      throw error;
    } finally {
      await page.close();
    }
  }

  async searchMovies(baseUrl, query) {
    const page = await this.browser.newPage();

    try {
      // Arama URL'i oluştur (her site farklı)
      const searchUrl = `${baseUrl}/search?q=${encodeURIComponent(query)}`;

      await page.goto(searchUrl, { waitUntil: "networkidle", timeout: 30000 });

      const html = await page.content();
      const $ = cheerio.load(html);

      const results = [];

      $(".search-result-item").each((i, elem) => {
        const title = $(elem).find(".title").text().trim();
        const poster = $(elem).find("img").attr("src");
        const url = $(elem).find("a").attr("href");

        if (title && url) {
          results.push({
            title,
            poster: poster?.startsWith("http") ? poster : baseUrl + poster,
            url: url?.startsWith("http") ? url : baseUrl + url,
          });
        }
      });

      logger.info(`Found ${results.length} results for "${query}"`);

      return {
        success: true,
        data: results,
        query,
      };
    } catch (error) {
      logger.error("Error searching movies:", error);
      throw error;
    } finally {
      await page.close();
    }
  }

  async getCategory(baseUrl, category) {
    // Kategori sayfası (aksiyon, komedi vs.)
    // Benzer mantık...

    return {
      success: true,
      data: [],
      category,
    };
  }

  // DİĞER SİTELER İÇİN BENZER FONKSİYONLAR

  async scrapeDizipal(action, params) {
    // Dizipal için özel scraper
  }

  async scrapeJetFilm(action, params) {
    // JetFilm için özel scraper
  }
}

module.exports = SiteScraper;
