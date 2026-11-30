import { browser } from 'wxt/browser';
import { isBlockedUrl } from '../src/blocklist';
import { askCompanion } from '../src/companion';
import { DEFAULT_SETTINGS, type Settings } from '../src/settings';
import { blockedTabsItem, readSettings, resumeItem, settingsItem } from '../src/storage';
import { isFreeNow, syncNow } from '../src/sync';

const BLOCK_PAGE = '/blocked.html';

const blockPageUrl = () => browser.runtime.getURL(BLOCK_PAGE);
const blockedDomains = (settings: Settings) => (settings.enabled ? settings.sites : []);

export default defineBackground(() => {
  // Serialize writes to the tab map and the tab updates that depend on it.
  let queue: Promise<unknown> = Promise.resolve();
  const serial = <T>(task: () => Promise<T>): Promise<T> => {
    const result = queue.then(task);
    queue = result.catch(() => undefined);
    return result;
  };

  // Tabs reloaded by reloadTabs must not start a lock, only a free-window check.
  const quietTabs = new Set<number>();

  // Redirect before the page loads. Firefox refuses DNR redirects to extension pages, so tabs.update is used.
  browser.webNavigation.onBeforeNavigate.addListener(
    async (details) => {
      if (details.frameId !== 0) return;
      const settings = await readSettings();
      if (!isBlockedUrl(details.url, blockedDomains(settings))) return;
      if (await isFreeNow()) return;
      // Firefox desktop with the companion (Linux or Windows): the companion starts the lock screen. Elsewhere it does not answer.
      const quiet = quietTabs.delete(details.tabId);
      const reply = await askCompanion({ type: quiet ? 'check' : 'blocked', host: new URL(details.url).hostname });
      if (reply?.free) return;
      await serial(async () => {
        const tabs = await blockedTabsItem.getValue();
        await blockedTabsItem.setValue({ ...tabs, [details.tabId]: details.url });
        await browser.tabs.update(details.tabId, { url: blockPageUrl() });
      });
    },
    { url: [{ schemes: ['http', 'https'] }] },
  );

  browser.tabs.onRemoved.addListener((tabId) =>
    serial(async () => {
      const tabs = { ...(await blockedTabsItem.getValue()) };
      if (!(tabId in tabs)) return;
      delete tabs[tabId];
      await blockedTabsItem.setValue(tabs);
    }),
  );

  // Send tabs back to the page they wanted once their domain is no longer blocked.
  const restoreTabs = (domains: string[]) =>
    serial(async () => {
      const tabs = await blockedTabsItem.getValue();
      const kept: Record<string, string> = {};
      for (const [key, url] of Object.entries(tabs)) {
        if (isBlockedUrl(url, domains)) {
          kept[key] = url;
          continue;
        }
        const tabId = Number(key);
        const tab = await browser.tabs.get(tabId).catch(() => undefined);
        if (tab?.url?.startsWith(blockPageUrl())) await browser.tabs.update(tabId, { url });
      }
      await blockedTabsItem.setValue(kept);
    });

  // Tabs already open on a newly blocked site reload, which runs the redirect above.
  const reloadTabs = async (domains: string[]) => {
    const tabs = await browser.tabs.query({});
    await Promise.all(
      tabs
        .filter((tab) => tab.id !== undefined && isBlockedUrl(tab.url ?? '', domains))
        .map((tab) => {
          quietTabs.add(tab.id!);
          setTimeout(() => quietTabs.delete(tab.id!), 5000);
          return browser.tabs.reload(tab.id!);
        }),
    );
  };

  // Content script on a blocked page: its time ran out or its free window ended. Block it now, remember the video second.
  browser.runtime.onMessage.addListener(async (message, sender) => {
    const tabId = sender.tab?.id;
    const url = sender.url;
    if (message?.type === 'gyst-block' && tabId !== undefined && url) {
      const settings = await readSettings();
      if (!isBlockedUrl(url, blockedDomains(settings)) || (await isFreeNow())) return { blocked: false };
      const reply = await askCompanion({ type: 'blocked', host: new URL(url).hostname });
      if (reply?.free) return { blocked: false };
      await serial(async () => {
        const now = Date.now();
        const resume = await resumeItem.getValue();
        const kept = Object.fromEntries(Object.entries(resume).filter(([, entry]) => now - entry.at < 30 * 60_000));
        if (typeof message.time === 'number' && message.time > 0) kept[url] = { time: message.time, at: now };
        await resumeItem.setValue(kept);
        const tabs = await blockedTabsItem.getValue();
        await blockedTabsItem.setValue({ ...tabs, [tabId]: url });
        await browser.tabs.update(tabId, { url: blockPageUrl() });
      });
      return { blocked: true };
    }
    if (message?.type === 'gyst-resume' && url) {
      const resume = await resumeItem.getValue();
      const entry = resume[url];
      if (!entry) return { time: null };
      const { [url]: _used, ...rest } = resume;
      await resumeItem.setValue(rest);
      return { time: entry.time };
    }
    return undefined;
  });

  // Pull server state regularly; the popup and block page sync on their own too.
  browser.alarms.create('gyst-sync', { periodInMinutes: 0.5 });
  browser.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === 'gyst-sync') void syncNow();
  });
  void syncNow();

  settingsItem.watch(async (next, previous) => {
    const current = blockedDomains(next);
    const before = blockedDomains(previous ?? DEFAULT_SETTINGS);
    await restoreTabs(current);
    const added = current.filter((domain) => !before.includes(domain));
    if (added.length > 0) await reloadTabs(added);
  });
});
