const express = require("express");
const router = express.Router();
const rateLimit = require("express-rate-limit");
const extractor = require("../core/extractor");
const SiteManager = require("../core/siteManager");
const db = require("../database/manager");
const logger = require("../utils/logger");

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: { error: "Too many requests" },
});

router.use(limiter);

// Health check
router.get("/health", (req, res) => {
  res.json({
    status: "ok",
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  });
});

// ==================== SİTE YÖNETİMİ ====================

// Tüm siteleri listele
router.get("/sites", async (req, res) => {
  try {
    const sites = await db.getSites();
    res.json({ success: true, data: sites });
  } catch (error) {
    logger.error("Failed to get sites:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Yeni site ekle
router.post("/sites", async (req, res) => {
  const { name, url, type = "movie" } = req.body;

  if (!name || !url) {
    return res.status(400).json({
      success: false,
      error: "Name and URL required",
    });
  }

  try {
    const manager = new SiteManager(extractor.browser);
    const result = await manager.addAndScrapeSite(name, url, type);

    res.json(result);
  } catch (error) {
    logger.error("Failed to add site:", error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

// Site'yi manuel scrape et
router.post("/sites/:id/scrape", async (req, res) => {
  const { id } = req.params;

  try {
    const manager = new SiteManager(extractor.browser);
    const result = await manager.scrapeSiteById(parseInt(id));

    res.json(result);
  } catch (error) {
    logger.error("Failed to scrape site:", error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

// Site sil
router.delete("/sites/:id", async (req, res) => {
  const { id } = req.params;

  try {
    await db.deleteSite(parseInt(id));
    res.json({ success: true, message: "Site deleted" });
  } catch (error) {
    logger.error("Failed to delete site:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ==================== KATALOG ====================

// Tüm filmler/diziler
router.get("/catalog", async (req, res) => {
  const { limit = 50, offset = 0, type, site_id } = req.query;

  try {
    let query = `
      SELECT c.*, s.name as site_name, s.url as site_url
      FROM content c
      JOIN sites s ON c.site_id = s.id
      WHERE 1=1
    `;
    const params = [];

    if (type) {
      query += " AND c.type = ?";
      params.push(type);
    }

    if (site_id) {
      query += " AND c.site_id = ?";
      params.push(parseInt(site_id));
    }

    query += " ORDER BY c.created_at DESC LIMIT ? OFFSET ?";
    params.push(parseInt(limit), parseInt(offset));

    const items = await db.all(query, params);

    res.json({
      success: true,
      data: items,
      pagination: {
        limit: parseInt(limit),
        offset: parseInt(offset),
        count: items.length,
      },
    });
  } catch (error) {
    logger.error("Failed to get catalog:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Arama
router.get("/search", async (req, res) => {
  const { q, limit = 50 } = req.query;

  if (!q) {
    return res.status(400).json({
      success: false,
      error: "Query parameter required",
    });
  }

  try {
    const results = await db.searchContent(q, parseInt(limit));

    res.json({
      success: true,
      data: results,
      query: q,
    });
  } catch (error) {
    logger.error("Search failed:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Tek bir içerik detayı
router.get("/content/:id", async (req, res) => {
  const { id } = req.params;

  try {
    const content = await db.get("SELECT * FROM content WHERE id = ?", [
      parseInt(id),
    ]);

    if (!content) {
      return res.status(404).json({
        success: false,
        error: "Content not found",
      });
    }

    res.json({ success: true, data: content });
  } catch (error) {
    logger.error("Failed to get content:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ==================== VIDEO EXTRACTION ====================

// Video URL çıkar (cache'den veya fresh)
router.post("/extract", async (req, res) => {
  const { url, content_id } = req.body;

  if (!url && !content_id) {
    return res.status(400).json({
      success: false,
      error: "URL or content_id required",
    });
  }

  try {
    let targetUrl = url;

    // content_id verilmişse, URL'i database'den al
    if (content_id) {
      const content = await db.get(
        "SELECT content_url, video_url, quality FROM content WHERE id = ?",
        [parseInt(content_id)]
      );

      if (!content) {
        return res.status(404).json({
          success: false,
          error: "Content not found",
        });
      }

      // Cache'de varsa direkt döndür
      if (content.video_url) {
        logger.info(`Returning cached video for content ${content_id}`);
        return res.json({
          success: true,
          data: {
            url: content.video_url,
            quality: content.quality,
            type: content.video_url.includes(".m3u8") ? "hls" : "mp4",
            cached: true,
          },
        });
      }

      targetUrl = content.content_url;
    }

    // Fresh extraction
    logger.info(`Extracting video from: ${targetUrl}`);
    const result = await extractor.extractFromUrl(targetUrl);

    // Database'e kaydet
    if (content_id) {
      await db.updateVideoUrl(parseInt(content_id), result.url, result.quality);
    }

    res.json({
      success: true,
      data: {
        ...result,
        cached: false,
      },
      timestamp: Date.now(),
    });
  } catch (error) {
    logger.error("Extraction failed:", error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

// 404 handler
router.use((req, res) => {
  res.status(404).json({ error: "Endpoint not found" });
});

module.exports = router;
