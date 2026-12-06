import { DEFAULTS, ID, LABEL, EVENT_TYPE } from './config.js';
import { TimeAnchorWorld, TOOL_SPEC } from './world.js';

export const timeAnchorDefinition = {
  id: ID,
  label: LABEL,
  defaults: () => ({ ...DEFAULTS }),
  create: (ctx) => new TimeAnchorWorld(ctx),
  describe: {
    tools: [structuredClone(TOOL_SPEC)],
    events: [{ type: EVENT_TYPE, description: '跨自然日、长间隔或时钟回拨时，随自然事件提供时间基准。', trigger: 'piggyback' }],
  },
};

export default timeAnchorDefinition;
