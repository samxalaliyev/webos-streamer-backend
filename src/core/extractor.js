const { chromium } = require("playwright-extra");
const StealthPlugin = require("puppeteer-extra-plugin-stealth")();
const Redis = require("ioredis");
const logger = require("../utils/logger");

class VideoExtractor {
  constructor() {
    this.browser = null;
    this.redis = null;
    this.initPromise = null;
  }

  async initialize() {
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      try {
        // Redis bağlantısı
        this.redis = new Redis(
          process.env.REDIS_URL || "redis://localhost:6379",
          {
            maxRetriesPerRequest: 3,
            enableReadyCheck: true,
            retryStrategy(times) {
              const delay = Math.min(times * 50, 2000);
              return delay;
            },
          }
        );

        this.redis.on("error", (err) => {
          logger.error("Redis error:", err);
        });

        // Playwright + Stealth
        chromium.use(StealthPlugin);

        this.browser = await chromium.launch({
          headless: true,
          args: [
            "--no-sandbox",
            "--disable-setuid-sandbox",
            "--disable-dev-shm-usage",
            "--disable-accelerated-2d-canvas",
            "--no-first-run",
            "--no-zygote",
            "--single-process",
            "--disable-gpu",
            "--disable-features=IsolateOrigins,site-per-process",
          ],
        });

        logger.info("VideoExtractor initialized successfully");
      } catch (error) {
        logger.error("Failed to initialize VideoExtractor:", error);
        throw error;
      }
    })();

    return this.initPromise;
  }

  async extractFromUrl(url) {
    await this.initialize();

    // Cache kontrolü
    const cacheKey = `video:${Buffer.from(url).toString("base64")}`;

    try {
      const cached = await this.redis.get(cacheKey);
      if (cached) {
        logger.info(`Cache hit for: ${url}`);
        return JSON.parse(cached);
      }
    } catch (error) {
      logger.warn("Redis get failed, continuing without cache:", error);
    }

    // Video extraction
    logger.info(`Extracting video from: ${url}`);
    const result = await this.genericExtract(url);

    // Cache'e kaydet (24 saat)
    try {
      await this.redis.setex(cacheKey, 86400, JSON.stringify(result));
    } catch (error) {
      logger.warn("Redis set failed, continuing without cache:", error);
    }

    return result;
  }

  async genericExtract(url) {
    const page = await this.browser.newPage();
    const videoUrls = [];

    // Network isteklerini dinle
    page.on("response", async (response) => {
      const resUrl = response.url();
      const contentType = response.headers()["content-type"] || "";

      // Video dosyalarını yakala
      if (
        resUrl.match(/\.(m3u8|mp4|mkv|webm|avi)(\?.*)?$/i) ||
        contentType.includes("video") ||
        contentType.includes("mpegurl") ||
        contentType.includes("application/vnd.apple.mpegurl")
      ) {
        videoUrls.push({
          url: resUrl,
          quality: this.detectQuality(resUrl),
          type: resUrl.includes(".m3u8") ? "hls" : "mp4",
        });

        logger.info(`Video URL found: ${resUrl.substring(0, 100)}...`);
      }
    });

    try {
      // Sayfayı yükle
      await page.goto(url, {
        waitUntil: "networkidle",
        timeout: 30000,
      });

      // Play button'a tıkla (varsa)
      await this.triggerVideoLoad(page);

      // Biraz daha bekle
      await page.waitForTimeout(5000);

      // Sayfadan direkt video elementi bul
      const directVideo = await page.evaluate(() => {
        const video = document.querySelector("video");
        if (video && video.src) {
          return video.src;
        }

        // iframe içinde video var mı?
        const iframe = document.querySelector("iframe");
        if (iframe && iframe.src) {
          return iframe.src;
        }

        return null;
      });

      if (directVideo && !videoUrls.find((v) => v.url === directVideo)) {
        videoUrls.push({
          url: directVideo,
          quality: this.detectQuality(directVideo),
          type: directVideo.includes(".m3u8") ? "hls" : "mp4",
        });
      }
    } catch (error) {
      logger.error("Error during extraction:", error);
      throw new Error(`Failed to extract video: ${error.message}`);
    } finally {
      await page.close();
    }

    if (videoUrls.length === 0) {
      throw new Error("No video URLs found on this page");
    }

    // En iyi kaliteyi seç
    return this.selectBestQuality(videoUrls);
  }

  async triggerVideoLoad(page) {
    try {
      const playSelectors = [
        'button[aria-label*="play" i]',
        'button[aria-label*="oynat" i]',
        ".play-button",
        ".play-btn",
        "#play",
        "button.vjs-big-play-button",
        ".video-play-button",
      ];

      for (const selector of playSelectors) {
        try {
          const button = await page.$(selector);
          if (button) {
            await button.click();
            await page.waitForTimeout(2000);
            logger.info(`Clicked play button: ${selector}`);
            break;
          }
        } catch (e) {
          // Devam et
        }
      }
    } catch (error) {
      logger.warn("No play button found or clickable");
    }
  }

  detectQuality(url) {
    const qualityMap = {
      2160: "4K",
      1440: "2K",
      1080: "1080p",
      720: "720p",
      480: "480p",
      360: "360p",
      240: "240p",
    };

    for (const [key, value] of Object.entries(qualityMap)) {
      if (url.includes(key)) return value;
    }
    return "Auto";
  }

  selectBestQuality(videoUrls) {
    const qualityOrder = [
      "4K",
      "2K",
      "1080p",
      "720p",
      "480p",
      "360p",
      "240p",
      "Auto",
    ];

    videoUrls.sort((a, b) => {
      return qualityOrder.indexOf(a.quality) - qualityOrder.indexOf(b.quality);
    });

    return {
      url: videoUrls[0].url,
      quality: videoUrls[0].quality,
      type: videoUrls[0].type,
      alternatives: videoUrls.slice(1, 3), // İlk 3 alternatif
    };
  }

  async close() {
    if (this.browser) {
      await this.browser.close();
      logger.info("Browser closed");
    }
    if (this.redis) {
      await this.redis.quit();
      logger.info("Redis connection closed");
    }
  }
}

module.exports = new VideoExtractor();
