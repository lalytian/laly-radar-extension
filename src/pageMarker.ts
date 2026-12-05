(function () {
  try {
    const win = window as unknown as {
      __LALY_RADAR_EXT__?: {
        version: string;
        protocolVersion: number;
        capabilities: string[];
      };
    };
    win.__LALY_RADAR_EXT__ = {
      version: '1.2.0',
      protocolVersion: 2,
      capabilities: ['side_panel', 'permissions_read', 'tab_stash_read', 'bookmarks_read'],
    };
  } catch {
    // Ignore locked page globals
  }
})();
