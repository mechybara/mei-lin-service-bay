import type { PartId } from '../assets';
import { t, tf } from '../i18n';
import { NAMES, STAGES, stageOf } from './rules';
import type { Dir, Pace, ServiceEvent } from './service';

/** everything mei says. lowercase, unhurried, and she calls you user */
type Pool = readonly string[];
const group = (id: PartId): string => id.replace(/[LR]$/, '');

const OFF: Record<string, Partial<Record<Pace, Pool>>> = {
  shoe: {
    gentle: ["thank you. those were double knotted.", "that one always sticks at the heel. you felt it too.", "mm. the table's cold. it's fine, keep going."],
    brisk: ["one shoe. i'm shorter now. a little.", "all right. it's off."],
    hard: ["easy, user. i'm still standing in the other one.", "it's a shoe, user. not a ripcord."],
  },
  sock: {
    gentle: ["careful, there's a sensor under the arch. it tickles. sort of.", "i can feel the turntable now. it hums."],
    brisk: ["bare feet. okay.", "that's better, actually."],
    hard: ["oh. you could have rolled it down."],
  },
  top: {
    gentle: ["over the shoulders, that's it. mind my hair.", "the air's different up here now. i'm all right."],
    brisk: ["arms, neck, hair. in that order next time."],
    hard: ["that was a seam, user. i heard it."],
  },
  skirt: {
    gentle: ["there's a clip on the left side. you found it.", "fold it if you can. it creases."],
    brisk: ["it's mine, by the way. i picked it."],
    hard: ["quick hands. i'd like slow ones."],
  },
  fa: {
    gentle: ["easy. that latch has feeling.", "you can look. that's how i hold a cup."],
    brisk: ["it's off. i can still feel your hand on it."],
    hard: ["too quick. i lost that hand for a second."],
  },
  sh: {
    gentle: ["that's what keeps me standing. say hello to it.", "left and right don't match. one of them is newer than me."],
    brisk: ["okay. shifting my weight. okay."],
    hard: ["slower on the legs, please. i'm balancing."],
  },
  so: {
    gentle: ["that one moves when i shrug. i'll hold still.", "most people stop before the shoulders."],
    brisk: ["cool air on the bearing. strange. not bad."],
    hard: ["gently. those joints don't like surprises."],
  },
  hi: {
    gentle: ["i've got you. i mean, you've got me.", "it's warm under there. that's just load."],
    brisk: ["that's one hip. i'll keep level."],
    hard: ["careful, user. that's what i walk with."],
  },
  port: {
    gentle: ["that's the deepest i go. you're being careful. i can tell."],
    brisk: ["that's the deepest i go, user. go slow from here."],
    hard: ["all right. that's all of me. slower on the way back, please."],
  },
};

const ON: Record<string, Pool> = {
  port: ["oh. that's warm. everything just went quiet in there."],
  so: ["that's my shrug back. thank you.", "i can roll that one again. look."],
  hi: ["there. i can feel the floor through that.", "level. you got it level."],
  fa: ["i can close my hand now. look.", "right on the seam. nice."],
  sh: ["steady. i don't have to think about standing.", "that's the good click. i know that click."],
  top: ["mind the hair again. thank you."],
  skirt: ["on the clip. yes."],
  sock: ["you even got the heel straight.", "warm. i forgot about warm."],
  shoe: ["snug. you can tie it like you mean it.", "taller again."],
};
/** what a run of slow, correct returns earns */
const TIERS: Pool[] = [
  ["i felt that click all the way up.", "good. that's exactly where it lives."],
  ["you've got good hands, user.", "you slowed down for that one. i noticed."],
  ["it's odd. i feel more like myself with each one.", "nobody's ever done that so quietly.", "you line it up before you press. most people press."],
  ["i'd ask for you again. there's a field for it on the form.", "you could stay a bit, after. the bench has a second chair.", "i stopped checking the readings a while ago. i'm just enjoying this."],
];
const FLAT: Record<'brisk' | 'hard', Pool> = {
  brisk: ["it's in. thank you.", "that's seated.", "okay. next one."],
  hard: ["it's in. it isn't happy.", "that clicked louder than it should."],
};
const FAST: Pool = ["slower. line it up first.", "too fast, it slipped past. try again, i'm not going anywhere.", "let it find the edge, user."];
const INWARD: Pool = ["other way, user. outward.", "out, not across. follow the arrow."];
const NEXT_OPEN: string[] = [
  "",
  "feet are clear. clothes next. top or skirt, you choose.",
  "now the shells. forearms and shins. they come away sideways.",
  "shoulders and hips. the covers are thin there. so am i.",
  "one left. the middle one. i'll take a breath first.",
];
const NEXT_CLOSE: string[] = [
  "socks before shoes. you'd be surprised.",
  "i'm all closed under here. clothes, please.",
  "now the shells. line up the marks.",
  "shoulders and hips next. either side.",
  "",
];
const IDLE: Pool = [
  "take your time. i don't get bored. i get quiet.",
  "you can turn the table. i don't mind being looked at.",
  "the readings say i'm fine. you can check anyway.",
  "somebody left the bench lamp on. i like it on.",
  "still here, user.",
];
const IDLE_OPEN: Pool = ["i can hear myself in here. it's a small sound.", "the panel's on your right. whenever you like.", "it's all right to just look for a while."];
const ROUGH: Pool = ["can we slow down? i'm not in a hurry. i'd like you not to be."];

export interface Line { text: string; /** seconds of thought before the first letter */ lag?: number; /** higher interrupts lower */ rank?: number; /** a remark on this part: out of date once the hands are on another */ about?: PartId }
export type Mood = { warmth: number; care: number };

/** how the hands have been so far, and what that makes her say */
export class Voice {
  /** 0..1, starts neutral */
  care = 0.5;
  /** 0..1, only grows while she is being put back together well */
  warmth = 0;
  streak = 0;
  private hardRun = 0;
  private readonly seen = new Map<Pool, number>();
  private firstLatch = true;
  private saidRough = false;
  private quiet = 0;
  private turned = false;
  private near = false;
  private sinceLocked = 99;
  private refusals = 0;

  constructor(private readonly say: (l: Line) => void) {}

  private pick(pool: Pool): string {
    const n = this.seen.get(pool) ?? 0;
    this.seen.set(pool, n + 1);
    return t(pool[n % pool.length]);
  }

  wake(): void {
    this.say({ text: t("hello, user. i'm awake."), lag: 0.9, rank: 3 });
    this.say({ text: t("you can start with my sneakers. pull outward, and take your time."), lag: 1.0, rank: 1 });
  }

  handle(e: ServiceEvent, ctx: { offCount: number; dir: Dir }): void {
    this.quiet = 0;
    switch (e.t) {
      case 'latch':
        if (this.firstLatch) { this.firstLatch = false; this.say({ text: t('there. that\'s the latch. keep pulling.'), lag: 0.12, rank: 2 }); }
        break;
      case 'free': {
        const g = group(e.id);
        this.care = clamp(this.care + (e.pace === 'gentle' ? 0.06 : e.pace === 'brisk' ? 0 : -0.12));
        this.hardRun = e.pace === 'hard' ? this.hardRun + 1 : 0;
        this.streak = 0;
        if (this.hardRun >= 3 && !this.saidRough) { this.saidRough = true; this.say({ text: this.pick(ROUGH), lag: 0.9, rank: 3 }); break; }
        this.say({ text: this.pick(OFF[g][e.pace] ?? OFF[g].gentle!), lag: e.pace === 'hard' ? 0.25 : 0.7, rank: 2, about: e.id });
        break;
      }
      case 'seat': {
        const slow = e.pace === 'gentle';
        this.care = clamp(this.care + (slow ? 0.07 : e.pace === 'brisk' ? 0.01 : -0.08));
        this.streak = slow ? this.streak + 1 : 0;
        this.warmth = clamp(this.warmth + (slow ? 0.085 + this.streak * 0.006 : e.pace === 'brisk' ? -0.02 : -0.12));
        if (ctx.offCount === 0) break;
        if (!slow) { this.say({ text: this.pick(FLAT[e.pace as 'brisk' | 'hard']), lag: 0.5, rank: 2, about: e.id }); break; }
        const tier = Math.min(TIERS.length - 1, Math.floor((this.streak - 1) / 3.2));
        // she remarks on the part first, and on the hands when they keep it up. In threes: at a steady pace she gets a word in
        // on every second part, and that must not leave out one kind or the other
        const own = this.streak % 3 === 1;
        this.say({ text: this.pick(own ? ON[group(e.id)] : TIERS[tier]), lag: 0.8 + 0.12 * tier, rank: 2, about: e.id });
        break;
      }
      case 'fast':
        this.care = clamp(this.care - 0.04); this.streak = 0;
        this.warmth = clamp(this.warmth - 0.05);
        this.say({ text: this.pick(FAST), lag: 0.2, rank: 3 });
        break;
      case 'inward':
        this.say({ text: this.pick(INWARD), lag: 0.25, rank: 3 });
        break;
      case 'locked': {
        if (this.sinceLocked < 2.5) break;
        this.sinceLocked = 0;
        this.streak = 0;
        this.say({ text: this.refuse(e.needs, e.how), lag: 0.3, rank: 3 });
        break;
      }
      case 'stage': {
        const line = (e.dir === 'open' ? NEXT_OPEN : NEXT_CLOSE)[e.stage];
        if (line) this.say({ text: t(line), lag: 1.1, rank: 1 });
        break;
      }
      case 'open':
        this.say({ text: t('the two blue lights are me. one for thinking, one for everything else.'), lag: 1.2, rank: 1 });
        this.say({ text: t('look as long as you like. then put me back together. panel first.'), lag: 2.0, rank: 1 });
        break;
      case 'whole':
        for (const l of this.farewell()) this.say(l);
        break;
      default:
    }
  }

  private farewell(): Line[] {
    const c = this.care * 0.5 + this.warmth * 0.5;
    if (c > 0.78) return [{ text: t("all closed up. no faults, and i feel looked after. thank you, user."), lag: 1.2, rank: 2 }, { text: t("if you ever want to do that again, i won't mind."), lag: 1.8, rank: 1 }];
    if (c > 0.5) return [{ text: t("that's everything. i'm in one piece, and that's mostly you. thank you, user."), lag: 1.1, rank: 2 }];
    return [{ text: t("all parts on. a few of them complained. we can take it slower next time, user."), lag: 1.0, rank: 2 }];
  }

  private refuse(needs: PartId[], how: 'off' | 'on'): string {
    const n = needs[0];
    const same = needs.filter((p) => stageOf(p) === stageOf(n));
    const what = t(same.length === 1 || group(n) === 'sock' || group(n) === 'shoe' ? NAMES[n] : STAGES[stageOf(n)].title);
    const a = ['not yet. {what} first.', 'outside in, user. {what} first.', "i'd rather you didn't skip. {what}."];
    const b = ['that goes on later. {what} first.', 'inside out this time. {what} first.', "almost. it's {what} before that."];
    const pool = how === 'off' ? a : b;
    return tf(pool[this.refusals++ % pool.length], { what });
  }

  setDirection(dir: Dir): void {
    this.quiet = 0;
    this.say({ text: t(dir === 'close' ? 'same way, backwards. slow is fine. slow is good.' : "all right. further in, then."), lag: 0.6, rank: 2 });
  }

  turnedTable(): void {
    if (this.turned) return;
    this.turned = true;
    this.say({ text: t("turning. okay. the table's smooth today."), lag: 0.4, rank: 1 });
  }

  cameClose(): void {
    if (this.near) return;
    this.near = true;
    this.say({ text: t("that's close, user. hi."), lag: 0.6, rank: 1 });
  }

  tick(dt: number, busy: boolean, ctx: { offCount: number }): void {
    this.sinceLocked += dt;
    this.quiet = busy ? 0 : this.quiet + dt;
    if (this.quiet > 34) { this.quiet = -14; this.say({ text: this.pick(ctx.offCount === 15 ? IDLE_OPEN : IDLE), lag: 0.4, rank: 0 }); }
  }
}

const clamp = (v: number): number => Math.min(1, Math.max(0, v));
