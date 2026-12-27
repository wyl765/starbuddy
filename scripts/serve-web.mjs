import { createServer } from 'node:http';
import sirv from 'sirv';

const serve = sirv('web-build');
const prefix = '/starbuddy/';
createServer((req, res) => {
  if (!req.url.startsWith(prefix)) {
    res.writeHead(404).end();
    return;
  }
  req.url = req.url.slice(prefix.length - 1);
  serve(req, res);
}).listen(8189, '127.0.0.1');
