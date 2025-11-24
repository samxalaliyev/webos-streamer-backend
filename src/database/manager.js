const sqlite3 = require("sqlite3").verbose();
const { promisify } = require("util");
const path = require("path");
const fs = require("fs");
const logger = require("../utils/logger");

class DatabaseManager {
  constructor() {
    this.db = null;
  }

  async initialize() {
    const dbPath = process.env.DATABASE_PATH || "./data/database.sqlite";
    const dbDir = path.dirname(dbPath);

    // Klasör yoksa oluştur
    if (!fs.existsSync(dbDir)) {
      fs.mkdirSync(dbDir, { recursive: true });
    }

    return new Promise((resolve, reject) => {
      this.db = new sqlite3.Database(dbPath, async (err) => {
        if (err) {
          logger.error("Database connection failed:", err);
          reject(err);
        } else {
          logger.success("Database connected");
          await this.createTables();
          resolve();
        }
      });
    });
  }

  async createTables() {
    const schema = fs.readFileSync(path.join(__dirname, "schema.sql"), "utf-8");

    return new Promise((resolve, reject) => {
      this.db.exec(schema, (err) => {
        if (err) {
          logger.error("Failed to create tables:", err);
          reject(err);
        } else {
          logger.success("Database tables ready");
          resolve();
        }
      });
    });
  }

  // Helper: Promise-based queries
  run(sql, params = []) {
    return new Promise((resolve, reject) => {
      this.db.run(sql, params, function (err) {
        if (err) reject(err);
        else resolve({ id: this.lastID, changes: this.changes });
      });
    });
  }

  get(sql, params = []) {
    return new Promise((resolve, reject) => {
      this.db.get(sql, params, (err, row) => {
        if (err) reject(err);
        else resolve(row);
      });
    });
  }

  all(sql, params = []) {
    return new Promise((resolve, reject) => {
      this.db.all(sql, params, (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });
  }

  // SITE YÖNETİMİ
  async addSite(name, url, type) {
    try {
      const result = await this.run(
        "INSERT INTO sites (name, url, type) VALUES (?, ?, ?)",
        [name, url, type]
      );
      logger.info(`Site added: ${name} (ID: ${result.id})`);
      return result.id;
    } catch (error) {
      if (error.message.includes("UNIQUE")) {
        throw new Error("Site already exists");
      }
      throw error;
    }
  }

  async getSites() {
    return await this.all("SELECT * FROM sites ORDER BY created_at DESC");
  }

  async getSite(id) {
    return await this.get("SELECT * FROM sites WHERE id = ?", [id]);
  }

  async updateSiteStatus(id, status, lastScraped = null) {
    return await this.run(
      "UPDATE sites SET status = ?, last_scraped = ? WHERE id = ?",
      [status, lastScraped || new Date().toISOString(), id]
    );
  }

  async deleteSite(id) {
    return await this.run("DELETE FROM sites WHERE id = ?", [id]);
  }

  // İÇERİK YÖNETİMİ
  async addContent(siteId, contentData) {
    const {
      title,
      originalTitle,
      year,
      posterUrl,
      backdropUrl,
      contentUrl,
      videoUrl,
      rating,
      genre,
      description,
      duration,
      type,
      quality,
      language,
    } = contentData;

    const result = await this.run(
      `
      INSERT INTO content (
        site_id, title, original_title, year, poster_url, backdrop_url,
        content_url, video_url, rating, genre, description,
        duration, type, quality, language
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
      [
        siteId,
        title,
        originalTitle,
        year,
        posterUrl,
        backdropUrl,
        contentUrl,
        videoUrl,
        rating,
        genre,
        description,
        duration,
        type,
        quality,
        language,
      ]
    );

    return result.id;
  }

  async getContent(siteId, limit = 50, offset = 0) {
    return await this.all(
      `
      SELECT * FROM content 
      WHERE site_id = ? 
      ORDER BY created_at DESC 
      LIMIT ? OFFSET ?
    `,
      [siteId, limit, offset]
    );
  }

  async getAllContent(limit = 100, offset = 0) {
    return await this.all(
      `
      SELECT c.*, s.name as site_name, s.url as site_url
      FROM content c
      JOIN sites s ON c.site_id = s.id
      ORDER BY c.created_at DESC
      LIMIT ? OFFSET ?
    `,
      [limit, offset]
    );
  }

  async searchContent(query, limit = 50) {
    return await this.all(
      `
      SELECT c.*, s.name as site_name
      FROM content c
      JOIN sites s ON c.site_id = s.id
      WHERE c.title LIKE ? OR c.original_title LIKE ?
      ORDER BY c.rating DESC, c.year DESC
      LIMIT ?
    `,
      [`%${query}%`, `%${query}%`, limit]
    );
  }

  async getContentByUrl(contentUrl) {
    return await this.get("SELECT * FROM content WHERE content_url = ?", [
      contentUrl,
    ]);
  }

  async updateVideoUrl(contentId, videoUrl, quality) {
    return await this.run(
      `
      UPDATE content 
      SET video_url = ?, quality = ?, updated_at = CURRENT_TIMESTAMP 
      WHERE id = ?
    `,
      [videoUrl, quality, contentId]
    );
  }

  async close() {
    return new Promise((resolve) => {
      this.db.close(() => {
        logger.info("Database connection closed");
        resolve();
      });
    });
  }
}

module.exports = new DatabaseManager();
