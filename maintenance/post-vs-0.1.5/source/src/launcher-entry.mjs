import { createProfileDuelController } from './launcher-adapter.mjs';
import { mountDuelWidget } from '../web/widget-view.mjs';

/**
 * Host adapter for a launcher-owned session. Pass the launcher's existing event
 * subscription and synchronous portrait-cache lookup; this module opens neither.
 */
export function mountPostVs({
  channel,
  subscribeSharedEvents,
  getCachedProfile,
  subscribePortraits = null,
  root = null,
  onSnapshot = () => {},
  opponent = null,
  voteConfig = {enabled:true},
} = {}) {
  if (typeof subscribeSharedEvents !== 'function') {
    throw new TypeError('Launcher shared-event subscription is required.');
  }

  const view = root ? mountDuelWidget(root) : null;
  const publishSnapshot = snapshot => {
    view?.render(snapshot);
    onSnapshot(snapshot);
  };
  const controller = createProfileDuelController({
    channel,
    subscribe: subscribeSharedEvents,
    getProfile: getCachedProfile,
    voteConfig,
  });
  const unsubscribeSnapshot = controller.subscribe(publishSnapshot);
  const unsubscribePortraits = subscribePortraits?.(username => controller.tick({refreshPortraits: true, portraitUsername: username}));
  if (opponent) controller.chooseOpponent(opponent);

  return {
    controller,
    destroy() {
      unsubscribePortraits?.();
      unsubscribeSnapshot();
      controller.close();
      view?.destroy();
    },
  };
}

// Retained adapter name for hosts already using the shared widget contract.
export const mountProfileDuel = mountPostVs;
