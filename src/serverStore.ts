import * as SecureStore from 'expo-secure-store';
import { configOf, NO_SERVERS, type ServerConfig } from './servers';

const KEY = 'tafarina_servers';

/** The servers kept on the device; none when nothing is kept or the store cannot be read. */
export async function loadServers(): Promise<ServerConfig> {
  try {
    const text = await SecureStore.getItemAsync(KEY);
    return text ? configOf(JSON.parse(text)) : NO_SERVERS;
  } catch {
    return NO_SERVERS;
  }
}

/** Keeps the servers on the device, in the same secure store as the session. */
export const saveServers = (config: ServerConfig) => SecureStore.setItemAsync(KEY, JSON.stringify(config));
