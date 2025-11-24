const express = require("express");
const router = express.Router();
const SiteScraper = require("../extractors/siteScraper");
const extractor = require("../core/extractor");
const logger = require("../utils/logger");

// Film listesi (ana sayfa)
router.get("/movies", async (req, res) => {
  const { site = "hdfilmcehennemi", page = 1 } = req.query;

  try {
    const scraper = new SiteScraper(extractor.browser);

    let result;
    switch (site) {
      case "hdfilmcehennemi":
        result = await scraper.scrapeHDFilmCehennemi("home");
        break;
      case "dizipal":
        result = await scraper.scrapeDizipal("home");
        break;
      default:
        return res.status(400).json({ error: "Unknown site" });
    }

    res.json(result);
  } catch (error) {
    logger.error("Error fetching movies:", error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

// Arama
router.get("/search", async (req, res) => {
  const { q, site = "hdfilmcehennemi" } = req.query;

  if (!q) {
    return res.status(400).json({ error: "Query parameter required" });
  }

  try {
    const scraper = new SiteScraper(extractor.browser);

    let result;
    switch (site) {
      case "hdfilmcehennemi":
        result = await scraper.scrapeHDFilmCehennemi("search", { query: q });
        break;
      default:
        return res.status(400).json({ error: "Unknown site" });
    }

    res.json(result);
  } catch (error) {
    logger.error("Error searching:", error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

// Kategoriler
router.get("/categories/:category", async (req, res) => {
  const { category } = req.params;
  const { site = "hdfilmcehennemi" } = req.query;

  try {
    const scraper = new SiteScraper(extractor.browser);

    const result = await scraper.scrapeHDFilmCehennemi("category", {
      category,
    });

    res.json(result);
  } catch (error) {
    logger.error("Error fetching category:", error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

// Desteklenen siteler listesi
router.get("/sites", (req, res) => {
  res.json({
    sites: [
      {
        id: "hdfilmcehennemi",
        name: "HDFilmCehennemi",
        features: ["movies", "search", "categories"],
      },
      {
        id: "dizipal",
        name: "Dizipal",
        features: ["series", "search"],
      },
    ],
  });
});

module.exports = router;
