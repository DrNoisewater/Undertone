const {app,BrowserWindow}=require('electron');
app.whenReady().then(()=>{const w=new BrowserWindow({width:900,height:600});w.loadURL(process.env.LAB_URL);w.show();w.focus();});
