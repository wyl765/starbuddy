import { isEnglish, restAction, soundHint, t } from '../i18n';
import { getToday } from '../engine';
import React from 'react';
import { Linking, Platform, Pressable, View } from 'react-native';
import { sound } from '../chime';
import { expo } from '../../app.json';
import { taskMeta, theme } from '../theme';
import type { AppData, Task } from '../types';
import { Button, Card, Icon, IconButton, Toggle, Txt, common } from '../components/ui';
import { getCollection, getExperience } from '../collections';
import { Collectible, CompanionArt } from '../components/CompanionArt';
import { stickerRule } from '../stickers';
import { FamilyManager, type FamilyProps } from '../components/Family';
import { TemplateSettings } from '../components/AgeTemplates';
import type { AgeGroup } from '../ageTemplates';

function SoundSettings({ family, updateFamily, busy }: FamilyProps & { busy: boolean }) {
  const [saveError, setSaveError] = React.useState('');
  const muted = React.useSyncExternalStore(sound.subscribe, sound.isMuted);
  const error = React.useSyncExternalStore(sound.subscribe, sound.error);
  const preview = React.useRef(0);
  const samples = ['chirp','combo4','jar','purr','victory','cheer'] as const;
  return <Card style={{gap:8}}>
    <View style={common.between}>
      <Txt size={18} weight="700">{t('声音','Sound')}</Txt>
      <Pressable accessibilityRole="button" disabled={muted} accessibilityState={{disabled:muted}}
        style={[common.row,{gap:8,minHeight:44,paddingHorizontal:16,borderRadius:22,backgroundColor:theme.purpleLight,opacity:muted?.55:1}]}
        onPress={() => sound.play(samples[preview.current++ % samples.length])}>
        <Icon name="volume-2"/><Txt weight="700">{t('试听音效','Test sound')}</Txt>
      </Pressable>
    </View>
    {muted ? <Txt size={13}>{t('请先在伙伴旁开启音效。','Turn sound on next to your buddy first.')}</Txt>
      : Platform.OS === 'web' && <Txt size={13} color={theme.muted}>{soundHint()}</Txt>}
    {!!error && <Txt accessibilityRole="alert" color={theme.red}>{error}</Txt>}
    <Toggle label={t('任务语音朗读按钮', 'Read-aloud buttons')} disabled={busy}
      hint={t('轻点小喇叭，听任务名称和说明。需设备有对应的本地语音。', 'Tap a speaker to hear the task and its notes. Requires an installed voice.')}
      value={family.settings.speechEnabled ?? true} onValueChange={speechEnabled => {
        setSaveError('');
        void updateFamily(f => ({ ...f, settings: { ...f.settings, speechEnabled } }))
          .catch((e: unknown) => setSaveError(e instanceof Error ? e.message : t('无法保存朗读设置。', 'Couldn’t save read-aloud settings.')));
      }} />
    {!!saveError && <Txt accessibilityRole="alert" color={theme.red}>{saveError}</Txt>}
  </Card>;
}

export default function SettingsScreen({ family, updateFamily, data, onRest, onReplay, onTask, onAppendTemplate, onDeleteTask, onRules, onExport, onImport, onPin, onLock, busy }: FamilyProps & {
  onAppendTemplate: (group: AgeGroup) => Promise<void>;
  onRest: () => void;
  onDeleteTask: (task: Task) => void;
  onReplay: () => void;
  data: AppData; onTask: (task: Task | null) => void; onRules: () => void; onExport: () => void; onImport: () => void; onPin: () => void; onLock: () => void; busy: boolean;
}) {
  const penalty = data.settings.penalty;
  const [linkError, setLinkError] = React.useState(false);
  const [languageError, setLanguageError] = React.useState('');
  const privacy = `https://wyl765.github.io/starbuddy/privacy.html${t('', '#en')}`;
  const language = family.settings.language ?? 'auto';
  const weekdays = isEnglish() ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] : Array.from('日一二三四五六', day => `周${day}`);
  const collection = getCollection(data);
  return <View style={{ gap: 16 }}>
    <View style={[common.between, { flexWrap: 'wrap' }]}><Txt size={23} weight="800">{t('家长小天地 ☕', 'Parents ☕')}</Txt><Button label={t('回到孩子模式', 'Kids’ mode')} icon="lock" onPress={onLock} variant="secondary" /></View>
    <Card style={{ gap: 12 }}>
      <View style={[common.row, { gap: 8 }]}><Icon name="globe" color={theme.purple} /><Txt size={18} weight="700">{t('语言', 'Language')}</Txt></View>
      <View accessibilityRole="radiogroup" accessibilityLabel={t('语言', 'Language')} style={[common.row, { backgroundColor: theme.purpleLight, borderRadius: 16, padding: 4 }]}>
        {([['auto', t('跟随系统', 'System')], ['zh', '简体中文'], ['en', 'English']] as const).map(([value, label]) => {
          const checked = value === language;
          return <Pressable key={value} accessibilityRole="radio" accessibilityLabel={label}
            accessibilityState={{ checked, disabled: busy }} aria-checked={checked} disabled={busy}
            onPress={() => {
              if (checked) return;
              setLanguageError('');
              void updateFamily(f => ({ ...f, settings: { ...f.settings, language: value } }))
                .catch((error: unknown) => setLanguageError(error instanceof Error ? error.message : t('无法保存语言设置。', 'Couldn’t save your language.')));
            }}
            style={({ pressed }) => [common.row, { flex: 1, minHeight: 44, gap: 4, justifyContent: 'center', borderRadius: 12,
              backgroundColor: checked ? theme.purple : 'transparent', opacity: pressed ? 0.75 : 1 }]}>
            {checked && <Icon name="check" size={14} color="white" />}
            <Txt size={13} weight="700" color={checked ? 'white' : theme.purpleDark} style={{ flexShrink: 1 }}>{label}</Txt>
          </Pressable>;
        })}
      </View>
      {!!languageError && <Txt accessibilityRole="alert" color={theme.red}>{languageError}</Txt>}
    </Card>
    <FamilyManager family={family} updateFamily={updateFamily} busy={busy} onPin={onPin} />
    <Card style={{ gap: 8, backgroundColor: theme.greenLight }}>
      <Txt weight="700">{t(`🌙 给${data.childName}放个小假`, `🌙 A break for ${data.childName}`)}</Txt>
      <Txt size={13} color="#426B5C">{t('休息一天，连续天数不增加也不归零。', 'Take a day off without adding to or losing your streak.')}</Txt>
      <Button label={restAction(!!data.days[getToday()]?.restReason)} onPress={onRest} disabled={busy} variant="secondary" />
    </Card>
    <SoundSettings family={family} updateFamily={updateFamily} busy={busy} />
    <TemplateSettings key={family.activeChildId} data={data} busy={busy} onAppend={onAppendTemplate} />
    <Card>
      <View style={common.between}><View style={[common.row, { flex: 1, gap: 15 }]}><View style={{ width: 57, height: 57, borderRadius: 19, backgroundColor: theme.purpleLight, justifyContent: 'center', alignItems: 'center' }}><CompanionArt kind={getExperience(data).collection} size={55} /></View><View style={{ flex: 1 }}><Txt size={18} weight="700">{t(`${data.childName}的成长计划`, `${data.childName}’s plan`)}</Txt><Txt size={12} color={theme.muted}>{isEnglish() ? `Since ${new Date(`${data.startedOn}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}` : `从 ${data.startedOn} 开始，记录每一点进步`}</Txt></View></View><IconButton icon="edit-2" label={t('修改孩子名字和规则', 'Edit child’s name and rules')} onPress={onRules} /></View>
    </Card>
    <Card>
      <View style={[common.between, { marginBottom: 8, flexWrap: 'wrap' }]}><Txt size={18} weight="700">{t('每天做些什么', 'Daily tasks')}</Txt><Button label={t('添加任务', 'Add task')} icon="plus" onPress={() => onTask(null)} variant="secondary" /></View>
      <Txt size={12} color={theme.muted}>{t('时间、重复日期和必做 / 选做，都可以自由安排。更改影响今天和以后，不改写历史。', 'Set the duration, repeat days and whether a task is required. Changes apply from today forward.')}</Txt>
      {!data.tasks.some(t => !t.archived) && <Txt style={common.hint}>{t('还没有小任务，点「添加任务」加一个吧。', 'No tasks yet. Tap “Add task” to get started.')}</Txt>}
      {data.tasks.filter((t) => !t.archived).map((task) => <Pressable key={task.id} onPress={() => onTask(task)} accessibilityRole="button" accessibilityLabel={t(`管理${task.title}`, `Manage ${task.title}`)} style={[common.between, { paddingVertical: 17, borderBottomWidth: 1, borderColor: theme.line }]}><View style={[common.row, { gap: 13, flex: 1 }]}><View style={{ backgroundColor: taskMeta[task.icon].bg, width: 46, height: 46, borderRadius: 13, alignItems: 'center', justifyContent: 'center' }}><Txt size={23}>{taskMeta[task.icon].emoji}</Txt></View><View style={{ flex: 1 }}><Txt size={14} weight="600">{task.title} <Txt size={11} color={theme.muted}>{task.required ? t('必做', 'Required') : t('选做', 'Optional')}</Txt></Txt><Txt size={11} color={theme.muted}>{task.weekdays.length === 7 ? t('每天', 'Every day') : task.weekdays.map(n => weekdays[n]).join(t('、', ', '))}{task.minutes ? t(` · ${task.minutes} 分钟`, ` · ${task.minutes} min`) : ''}</Txt></View></View><Icon name="chevron-right" size={17} /></Pressable>)}
      {data.tasks.some(t => t.archived) && <View style={{ marginTop: 17, gap: 8 }}>
        <Txt size={12} color={theme.muted}>{t('已归档 · 点击任务可编辑并恢复', 'Archived · Tap a task to edit or restore it')}</Txt>
        {data.tasks.filter(t => t.archived).map(task => <View key={task.id} style={[common.between, { flexWrap: 'wrap' }]}>
          <Button label={`${taskMeta[task.icon].emoji} ${task.title}`} variant="ghost" style={{ flex: 1 }} onPress={() => onTask(task)} />
          <Button label={t('永久删除', 'Delete forever')} variant="danger" disabled={busy} onPress={() => onDeleteTask(task)} />
        </View>)}
      </View>}
    </Card>
    <Card>
      <View style={[common.between, { flexWrap: 'wrap' }]}><Txt size={18} weight="700">{t('规则速览', 'How it works')}</Txt><Button label={t('调整规则', 'Edit rules')} icon="sliders" onPress={onRules} variant="ghost" /></View>
      <View style={{ gap: 17, marginTop: 15 }}>{[
        ['star', t('每一份努力都算数', 'Every effort counts'), t(`必做任务全部完成 +1，家长可多次奖励，每次 1–99 ${collection.unit}${collection.name}。`, `Finish all required tasks to earn 1 ${collection.shortName.toLowerCase()}. Parents can give multiple bonuses of 1–99 ${collection.name} each.`)],
        ['heart', t('身体和心情，永远更重要', 'Well-being comes first'), t('选做和请假项不计入必做。零必做不发基础奖励；整天请假暂停所有奖励，取消后恢复。', 'Optional and excused tasks don’t count. No required tasks means no daily reward. A full day off pauses all rewards until you cancel it.')],
        ['star', t('积攒努力，兑现心愿', 'Save up for a wish'), t('累计收获让伙伴升级。礼品屋兑换只扣余额，不影响已解锁的装扮。', 'Lifetime earnings level up your buddy. Redeeming a wish only changes your balance. You keep all unlocked outfits.')],
        ['star', t('盲盒贴纸收集本', 'Mystery sticker album'), `${stickerRule()} ${t('完成当天所有有效必做项算全勤。撤销不收回贴纸，补足进度再发新盒。', 'Finish all required tasks that aren’t excused for a full day. You keep stickers after an undo, but must catch up before earning another box.')}`],
        ['minus-circle', penalty.enabled
          ? t(`每连续 ${penalty.afterDays} 个未完成日，扣 ${penalty.stars} ${collection.unit}${collection.name}`, `Deduct ${penalty.stars} ${penalty.stars === 1 ? collection.shortName.toLowerCase() : collection.name} ${penalty.afterDays === 1 ? 'for each missed day' : `every ${penalty.afterDays} missed days in a row`}`)
          : t(`未完成不${collection.deduct}`, 'No deductions for missed days'),
        penalty.enabled ? t(`已开启约定${collection.deduct} · 只结算已结束日期 · 不扣到负数`, 'Only past days count. Your balance won’t go below zero.') : t(`默认用鼓励帮助坚持。也可以按家庭约定开启${collection.deduct}。`, 'Encouragement is the default. You can turn on deductions if your family agrees.')],
      ].map(([icon, title, description]) => <View key={title} style={[common.row, { alignItems: 'flex-start', gap: 13 }]}>{icon === 'star' ? <Collectible kind={getExperience(data).collection} size={22} /> : <Icon name={icon === 'heart' ? 'heart' : 'minus-circle'} color={theme.purple} size={19} />}<View style={{ flex: 1 }}><Txt weight="600" size={13}>{title}</Txt><Txt size={12} color={theme.muted} style={{ marginTop: 3 }}>{description}</Txt></View></View>)}</View>
      <Txt size={11} color={theme.purple} style={{ marginTop: 20 }}>{t(`${collection.deduct}规则调整从明天开始，不追溯历史。休息日暂停连续坚持天数，连续未完成天数清零。`, 'Changes to deductions start tomorrow and never affect past days. Days off pause your streak and reset consecutive misses.')}</Txt>
      <Button label={t('重看新手引导', 'Replay the tour')} variant="secondary" onPress={onReplay} style={{ marginTop: 14 }} />
    </Card>
    <Card>
      <View style={common.between}><Txt size={18} weight="700">{t('家长保护', 'Parent PIN')}</Txt><Icon name="shield" color={theme.purple} /></View>
      <Txt size={13} color={theme.muted} style={{ marginTop: 12, marginBottom: 16 }}>{data.settings.parentPinHash ? t('已设置家长密码。修改规则、补打卡、额外奖励和兑换礼物都需要家长模式。', 'Your PIN is set. Enter parent mode to change rules, update past check-ins, give bonuses or redeem wishes.') : t('还没有设置家长密码。建议设置后，再把设备交给孩子打卡。未设置时，确认身份即可进入。', 'No PIN yet. Set one before handing the device to your child. Without a PIN, a simple confirmation opens parent mode.')}</Txt>
      <Button label={data.settings.parentPinHash ? t('修改家长密码', 'Change PIN') : t('设置家长密码', 'Set PIN')} variant="secondary" icon="key" onPress={onPin} style={{ alignSelf: 'flex-start' }} />
      <Txt size={11} color={theme.subtle} style={{ marginTop: 12 }}>{t('用于防止误操作，不是数据加密。请妥善记住密码；本地应用不提供云端找回。', 'A PIN prevents accidental changes. It doesn’t encrypt your data. Keep it safe as there’s no online recovery.')}</Txt>
    </Card>
    <Card>
      <View style={common.between}><Txt size={18} weight="700">{t('数据只属于你们', 'Your family’s data')}</Txt><Icon name="hard-drive" color={theme.green} /></View>
      <Txt color={theme.muted} size={13} style={{ marginTop: 12, lineHeight: 23 }}>{t('无需登录，没有云端存储。所有孩子的任务、打卡、奖励和礼品记录都保存在当前设备。换设备时，导出完整家庭备份，再到新设备导入即可。', 'No sign-in or cloud storage. Every child’s tasks, check-ins, rewards and redemptions stay on this device. To switch devices, export a family backup and import it on the new device.')}</Txt>
      <View style={[common.wrap, { marginTop: 19 }]}><Button label={busy ? t('处理中…', 'Working…') : t('导出完整备份', 'Export full backup')} icon="download" onPress={onExport} disabled={busy} /><Button label={t('从备份导入', 'Import backup')} icon="upload" variant="secondary" onPress={onImport} disabled={busy} /></View>
      <View style={[common.hint, { marginTop: 18, backgroundColor: theme.yellowLight }]}><Txt size={12} color="#A18B5F">{t('请定期导出备份。卸载 App 或清理浏览器数据可能丢失记录。备份包含孩子名字、全部记录及家长密码摘要，请保存在私人位置。导入将替换当前记录，不会自动合并。', 'Back up regularly. Uninstalling the app or clearing browser data can erase records. Backups include children’s names, all records and the parent PIN hash. Store them privately. Importing replaces current records rather than merging them.')}</Txt></View>
    </Card>
    <View style={{ alignItems: 'center', gap: 5, paddingVertical: 8 }}>
      <Txt size={12} color={theme.muted}>{t('记录仅保存在本机。导出的 JSON 未加密，请妥善保管。', 'Records stay on this device. Keep exported JSON files private: they aren’t encrypted.')}</Txt>
      <Button label={t('隐私政策', 'Privacy policy')} icon="shield" variant="ghost" onPress={() => {
        setLinkError(false);
        void Linking.openURL(privacy).catch(() => setLinkError(true));
      }} />
      {linkError && <Txt color={theme.red}>{t('无法打开，请在浏览器访问', 'Couldn’t open the link. Visit this address in your browser:')} {privacy}</Txt>}
      <Txt size={14} weight="700" color={theme.purple}>{t('星伴 · StarBuddy', 'StarBuddy')}</Txt>
      <Txt size={11} color={theme.subtle}>{t(`版本 ${expo.version} · 陪伴每一个小小的成长`, `Version ${expo.version} · Growing together, step by step`)}</Txt>
    </View>
  </View>;
}
