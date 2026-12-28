const express = require('express');
const path = require('path');

function createServer(root = path.join(__dirname, '..', 'dist')) {
  const app = express();
  app.disable('x-powered-by');
  if (path.resolve(root) === path.resolve(__dirname, '../dist')) {
    app.get('/works/2612-5/environment.js', (req, res) => {
      res.set('Cache-Control', 'no-store');
      res.sendFile(path.join(__dirname, 'lecture-preview.js'));
    });
  }
  app.use(express.static(root));
  return app;
}

function listenLocal(app, port = 8080) {
  return new Promise((resolve, reject) => {
    const server = app.listen(port, '127.0.0.1', error => {
      if (error) reject(error);
      else resolve(server);
    });
  });
}

module.exports = { createServer, listenLocal };
