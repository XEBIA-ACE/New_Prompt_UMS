import 'dotenv/config';
import { AddressInfo } from 'net';
import { createApp } from './app';
import { loadEnvConfig } from './config/env';

const envConfig = loadEnvConfig();
const container = createApp(envConfig);

const listenPort = envConfig.port ?? 0;

const onListening = (): void => {
  const address = server.address() as AddressInfo | null;
  const boundPort = address ? address.port : listenPort;
  const hostInfo = envConfig.host ? `${envConfig.host}:` : '';
  console.log(
    `[${envConfig.serviceName}] Auth & MFA Service started (${envConfig.nodeEnv}) listening on ${hostInfo}${boundPort}`,
  );
};

const server = envConfig.host
  ? container.app.listen(listenPort, envConfig.host, onListening)
  : container.app.listen(listenPort, onListening);

function shutdown(): void {
  console.log(`[${envConfig.serviceName}] Shutting down gracefully...`);
  server.close(() => {
    void container.close().finally(() => {
      process.exit(0);
    });
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
