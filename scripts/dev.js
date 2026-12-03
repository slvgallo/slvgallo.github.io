const { createServer, listenLocal } = require('./server');
const path = require('path');
const chokidar = require('chokidar');
const { SiteBuilder } = require('./build');

class DevServer {
  constructor(port = 8080) {
    this.port = port;
    this.app = createServer();
    this.builder = new SiteBuilder();
    this.isBuilding = false;
    this.buildQueue = false;
  }

  async rebuild(changedFile) {
    if (this.isBuilding) {
      this.buildQueue = true;
      return;
    }

    this.isBuilding = true;
    console.log(`\n📝 File changed: ${changedFile}`);
    console.log('🔄 Rebuilding...\n');

    try {
      await this.builder.build();
      
      if (this.buildQueue) {
        this.buildQueue = false;
        this.isBuilding = false;
        await this.rebuild('queued changes');
      } else {
        this.isBuilding = false;
      }
    } catch (error) {
      console.error('❌ Rebuild failed:', error.message);
      this.isBuilding = false;
    }
  }

  setupWatcher() {
    const watchPaths = [
      path.join(__dirname, '..', 'data'),
      path.join(__dirname, '..', 'templates'),
      path.join(__dirname, '..', 'css'),
      path.join(__dirname, '..', 'js'),
      path.join(__dirname, '..', 'works'),
      path.join(__dirname, '..', 'viewers')
    ];

    const watcher = chokidar.watch(watchPaths, {
      ignored: /(^|[\/\\])\../, // ignore dotfiles
      persistent: true,
      ignoreInitial: true
    });

    watcher.on('all', (event, filePath) => {
      if (!['add', 'change', 'unlink'].includes(event)) return;
      this.rebuild(path.relative(process.cwd(), filePath));
    });

    console.log('\n👀 Watching for changes in:');
    watchPaths.forEach(p => console.log(`   - ${path.relative(process.cwd(), p)}/`));
    console.log();
  }

  async start() {
    // 初回ビルド
    await this.builder.build();

    // Start watching only after binding succeeds, so a busy port exits cleanly.
    this.server = await listenLocal(this.app, this.port);
    this.setupWatcher();
    console.log(`\n🚀 Dev server running at http://127.0.0.1:${this.server.address().port}/`);
    console.log('   Press Ctrl+C to stop\n');
  }
}

if (require.main === module) {
  const server = new DevServer(8080);
  server.start().catch(err => {
    console.error(err);
    process.exit(1);
  });
}

module.exports = { DevServer };
