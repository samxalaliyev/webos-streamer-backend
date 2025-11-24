const cheerio = require("cheerio");
const logger = require("../utils/logger");

class UniversalScraper {
  constructor(browser) {
    this.browser = browser;
  }

  async scrapeSite(siteUrl, siteType = "movie") {
    logger.info(`Starting to scrape: ${siteUrl}`);

    const page = await this.browser.newPage();

    try {
      await page.goto(siteUrl, {
        waitUntil: "networkidle",
        timeout: 30000,
      });

      // Sayfayı biraz scroll et (lazy load için)
      await this.autoScroll(page);

      const html = await page.content();
      const $ = cheerio.load(html);

      // Akıllı film/dizi kartı tespiti
      const items = this.detectMovieCards($);

      logger.success(`Found ${items.length} items on ${siteUrl}`);

      return items;
    } catch (error) {
      logger.error(`Failed to scrape ${siteUrl}:`, error);
      throw error;
    } finally {
      await page.close();
    }
  }

  detectMovieCards($) {
    const items = [];

    // Yaygın film kartı seçicileri
    const selectors = [
      ".movie-item, .film-item, .video-item",
      ".movie-card, .film-card",
      ".post, .entry",
      'article[class*="movie"], article[class*="film"]',
      '[class*="grid"] > div[class*="item"]',
      ".movies-list > li, .films-list > li",
    ];

    let foundElements = $();

    // Seçicileri dene
    for (const selector of selectors) {
      const elements = $(selector);
      if (elements.length > 5) {
        // En az 5 eleman bulunmalı
        foundElements = elements;
        logger.info(`Using selector: ${selector} (${elements.length} items)`);
        break;
      }
    }

    if (foundElements.length === 0) {
      logger.warn("No movie cards detected with standard selectors");
      return [];
    }

    // Her karttan veri çek
    foundElements.each((i, elem) => {
      const item = this.extractItemData($, $(elem));
      if (item && item.title && item.url) {
        items.push(item);
      }
    });

    return items;
  }

  extractItemData($, element) {
    // Başlık tespiti
    const title =
      element
        .find(".title, .name, h2, h3, .movie-title, .film-title")
        .first()
        .text()
        .trim() ||
      element.find("a").first().attr("title") ||
      element.find("img").first().attr("alt") ||
      "";

    // URL tespiti
    const url =
      element.find("a").first().attr("href") || element.attr("href") || "";

    // Poster tespiti
    const poster =
      element.find("img").first().attr("src") ||
      element.find("img").first().attr("data-src") ||
      element
        .find('[style*="background-image"]')
        .css("background-image")
        ?.match(/url\(['"]?([^'"]+)['"]?\)/)?.[1] ||
      "";

    // Yıl tespiti
    const yearMatch = element.text().match(/\b(19|20)\d{2}\b/);
    const year = yearMatch ? parseInt(yearMatch[0]) : null;

    // Rating tespiti
    const ratingText = element.find(".rating, .imdb, .score").first().text();
    const ratingMatch = ratingText.match(/(\d+\.?\d*)/);
    const rating = ratingMatch ? parseFloat(ratingMatch[1]) : null;

    // Kalite tespiti
    const qualityText = element.find(".quality, .resolution").first().text();
    const quality = qualityText.match(/(4K|2K|1080p|720p|480p)/i)?.[0] || null;

    return {
      title: this.cleanText(title),
      url: this.normalizeUrl(url, $("base").attr("href") || ""),
      poster: this.normalizeUrl(poster, $("base").attr("href") || ""),
      year,
      rating,
      quality,
    };
  }

  async autoScroll(page) {
    await page.evaluate(async () => {
      await new Promise((resolve) => {
        let totalHeight = 0;
        const distance = 500;
        const timer = setInterval(() => {
          window.scrollBy(0, distance);
          totalHeight += distance;

          if (totalHeight >= document.body.scrollHeight || totalHeight > 3000) {
            clearInterval(timer);
            resolve();
          }
        }, 100);
      });
    });
  }

  cleanText(text) {
    return text
      .replace(/\s+/g, " ")
      .replace(/[^\w\s\-:().,']/g, "")
      .trim();
  }

  normalizeUrl(url, baseUrl) {
    if (!url) return "";

    try {
      // Tam URL ise
      if (url.startsWith("http")) {
        return url;
      }

      // Relative URL ise
      const base = new URL(baseUrl);
      return new URL(url, base.origin).href;
    } catch (e) {
      return url;
    }
  }

  // Detay sayfası scraping
  async scrapeDetailPage(pageUrl) {
    const page = await this.browser.newPage();

    try {
      await page.goto(pageUrl, {
        waitUntil: "networkidle",
        timeout: 30000,
      });

      const html = await page.content();
      const $ = cheerio.load(html);

      // Detaylı bilgiler
      const title = $("h1").first().text().trim();
      const description =
        $(".description, .summary, .plot, .overview").first().text().trim() ||
        $('meta[name="description"]').attr("content") ||
        "";

      const poster =
        $(".poster img, .cover img").first().attr("src") ||
        $('meta[property="og:image"]').attr("content") ||
        "";

      const backdrop = $(".backdrop, .fanart").first().attr("src") || "";

      // Genre
      const genres = [];
      $(".genre, .category, .tag").each((i, el) => {
        genres.push($(el).text().trim());
      });

      // IMDb rating
      const imdbRating =
        $(".imdb-rating, .rating")
          .first()
          .text()
          .match(/(\d+\.?\d*)/)?.[1] || null;

      // Süre (dakika)
      const durationText = $(".duration, .runtime").first().text();
      const durationMatch = durationText.match(/(\d+)\s*(dk|min|dakika)/i);
      const duration = durationMatch ? parseInt(durationMatch[1]) : null;

      return {
        title,
        description: this.cleanText(description),
        poster: this.normalizeUrl(poster, pageUrl),
        backdrop: this.normalizeUrl(backdrop, pageUrl),
        genre: genres.join(", "),
        rating: imdbRating ? parseFloat(imdbRating) : null,
        duration,
      };
    } catch (error) {
      logger.error(`Failed to scrape detail page: ${pageUrl}`, error);
      return {};
    } finally {
      await page.close();
    }
  }
}

module.exports = UniversalScraper;
