const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("marketGridDesktop", {
  isDesktop: true,
  notify: (title, body) => {
    ipcRenderer.send("mg-notify", {
      title: String(title || "Market Grid Alert"),
      body: String(body || ""),
    });
  },
});
