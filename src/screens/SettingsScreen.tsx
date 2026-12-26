import React from 'react';
import { Pressable, View } from 'react-native';
import { taskMeta, theme } from '../theme';
import type { AppData, Task } from '../types';
import { Button, Card, Icon, IconButton, Txt, common } from '../components/ui';
import { getCollection, getExperience } from '../collections';
import { Collectible, CompanionArt } from '../components/CompanionArt';
import { FamilyManager, type FamilyProps } from '../components/Family';
import { backupTip, installSteps } from '../pwaInstall';

function InstallGuide() {
  return <Card style={{ padding: 16, gap: 12 }}>
    <View style={common.between}>
      <Txt size={18} weight="700">添加到手机桌面</Txt>
      <Icon name="smartphone" color={theme.purple} />
    </View>
    {([
      ['微信', 'more-horizontal', installSteps.wechat.join('，再')],
      ['iPhone · Safari / Edge / Chrome', 'share', installSteps.ios.join('，')],
      ['Android Chrome / 电脑浏览器', 'more-vertical', installSteps.menu.join('，')],
    ] as const).map(([title, icon, instructions]) => <View key={title} style={[common.row, { gap: 12 }]}>
      <View style={{ backgroundColor: theme.purpleLight, padding: 11, borderRadius: 14 }}>
        <Icon name={icon} color={theme.purpleDark} />
      </View>
      <View style={{ flex: 1 }}>
        <Txt weight="700" size={13}>{title}</Txt>
        <Txt size={12} color={theme.muted}>{instructions}</Txt>
      </View>
    </View>)}
    <Txt size={12} color={theme.purpleDark}>{backupTip}若从桌面打开时没有记录，再导入备份。</Txt>
  </Card>;
}

export default function SettingsScreen({ family, updateFamily, data, onReplay, onTask, onDeleteTask, onRules, onExport, onImport, onPin, onLock, busy }: FamilyProps & {
  onDeleteTask: (task: Task) => void;
  onReplay: () => void;
  data: AppData; onTask: (task: Task | null) => void; onRules: () => void; onExport: () => void; onImport: () => void; onPin: () => void; onLock: () => void; busy: boolean;
}) {
  const penalty = data.settings.penalty;
  const collection = getCollection(data);
  return <View style={{ gap: 16 }}>
    <View style={[common.between, { flexWrap: 'wrap' }]}><Txt size={23} weight="800">家长小天地 ☕</Txt><Button label="回到孩子模式" icon="lock" onPress={onLock} variant="secondary" /></View>
    <FamilyManager family={family} updateFamily={updateFamily} busy={busy} onPin={onPin} />
    <InstallGuide />
    <Card>
      <View style={common.between}><View style={[common.row, { flex: 1, gap: 15 }]}><View style={{ width: 57, height: 57, borderRadius: 19, backgroundColor: theme.purpleLight, justifyContent: 'center', alignItems: 'center' }}><CompanionArt kind={getExperience(data).collection} size={55} /></View><View style={{ flex: 1 }}><Txt size={18} weight="700">{data.childName}的成长计划</Txt><Txt size={12} color={theme.muted}>从 {data.startedOn} 开始，记录每一点进步</Txt></View></View><IconButton icon="edit-2" label="修改孩子名字和规则" onPress={onRules} /></View>
    </Card>
    <Card>
      <View style={[common.between, { marginBottom: 8 }]}><Txt size={18} weight="700">每天做些什么</Txt><Button label="添加任务" icon="plus" onPress={() => onTask(null)} variant="secondary" /></View>
      <Txt size={12} color={theme.muted}>时间、重复日期和必做 / 选做，都可以自由安排。更改影响今天和以后，不改写历史。</Txt>
      {!data.tasks.some(t => !t.archived) && <Txt style={common.hint}>还没有小任务，点「添加任务」加一个吧。</Txt>}
      {data.tasks.filter((t) => !t.archived).map((task) => <Pressable key={task.id} onPress={() => onTask(task)} accessibilityRole="button" accessibilityLabel={`管理${task.title}`} style={[common.between, { paddingVertical: 17, borderBottomWidth: 1, borderColor: theme.line }]}><View style={[common.row, { gap: 13, flex: 1 }]}><View style={{ backgroundColor: taskMeta[task.icon].bg, width: 46, height: 46, borderRadius: 13, alignItems: 'center', justifyContent: 'center' }}><Txt size={23}>{taskMeta[task.icon].emoji}</Txt></View><View style={{ flex: 1 }}><Txt size={14} weight="600">{task.title} <Txt size={11} color={theme.muted}>{task.required ? '必做' : '选做'}</Txt></Txt><Txt size={11} color={theme.muted}>{task.weekdays.length === 7 ? '每天' : task.weekdays.map((n) => `周${'日一二三四五六'[n]}`).join('、')}{task.minutes ? ` · ${task.minutes} 分钟` : ''}</Txt></View></View><Icon name="chevron-right" size={17} /></Pressable>)}
      {data.tasks.some(t => t.archived) && <View style={{ marginTop: 17, gap: 8 }}>
        <Txt size={12} color={theme.muted}>已归档 · 点击任务可编辑并恢复</Txt>
        {data.tasks.filter(t => t.archived).map(t => <View key={t.id} style={common.between}>
          <Button label={`${taskMeta[t.icon].emoji} ${t.title}`} variant="ghost" style={{ flex: 1 }} onPress={() => onTask(t)} />
          <Button label="永久删除" variant="danger" disabled={busy} onPress={() => onDeleteTask(t)} />
        </View>)}
      </View>}
    </Card>
    <Card>
      <View style={common.between}><Txt size={18} weight="700">规则速览</Txt><Button label="调整规则" icon="sliders" onPress={onRules} variant="ghost" /></View>
      <View style={{ gap: 17, marginTop: 15 }}>{[
        ['star', `每天最多 2 ${collection.unit}${collection.name}`, '必做任务全部完成 +1，家长认可的额外表现 +1。'],
        ['heart', '身体和心情，永远更重要', '选做和请假项不计入必做。零必做不发基础奖励；整天请假暂停所有奖励，取消后恢复。'],
        ['star', '积攒努力，兑现心愿', '累计收获让伙伴升级。礼品屋兑换只扣余额，不影响已解锁的装扮。'],
        ['minus-circle', penalty.enabled ? `每连续 ${penalty.afterDays} 个未完成日，扣 ${penalty.stars} ${collection.unit}${collection.name}` : `未完成不${collection.deduct}`, penalty.enabled ? `已开启约定${collection.deduct} · 只结算已结束日期 · 不扣到负数` : `默认用鼓励帮助坚持。也可以按家庭约定开启${collection.deduct}。`],
      ].map(([icon, title, description]) => <View key={title} style={[common.row, { alignItems: 'flex-start', gap: 13 }]}>{icon === 'star' ? <Collectible kind={getExperience(data).collection} size={22} /> : <Icon name={icon === 'heart' ? 'heart' : 'minus-circle'} color={theme.purple} size={19} />}<View style={{ flex: 1 }}><Txt weight="600" size={13}>{title}</Txt><Txt size={12} color={theme.muted} style={{ marginTop: 3 }}>{description}</Txt></View></View>)}</View>
      <Txt size={11} color={theme.purple} style={{ marginTop: 20 }}>{collection.deduct}规则调整从明天开始，不追溯历史。请假会中断连续未完成计数。</Txt>
      <Button label="重看新手引导" variant="secondary" onPress={onReplay} style={{ marginTop: 14 }} />
    </Card>
    <Card>
      <View style={common.between}><Txt size={18} weight="700">家长保护</Txt><Icon name="shield" color={theme.purple} /></View>
      <Txt size={13} color={theme.muted} style={{ marginTop: 12, marginBottom: 16 }}>{data.settings.parentPinHash ? '已设置家长密码。修改规则、补打卡、额外奖励和兑换礼物都需要家长模式。' : '还没有设置家长密码。建议设置后，再把设备交给孩子打卡。未设置时，确认身份即可进入。'}</Txt>
      <Button label={data.settings.parentPinHash ? '修改家长密码' : '设置家长密码'} variant="secondary" icon="key" onPress={onPin} style={{ alignSelf: 'flex-start' }} />
      <Txt size={11} color={theme.subtle} style={{ marginTop: 12 }}>用于防止误操作，不是数据加密。请妥善记住密码；本地应用不提供云端找回。</Txt>
    </Card>
    <Card>
      <View style={common.between}><Txt size={18} weight="700">数据只属于你们</Txt><Icon name="hard-drive" color={theme.green} /></View>
      <Txt color={theme.muted} size={13} style={{ marginTop: 12, lineHeight: 23 }}>无需登录，没有云端存储。所有孩子的任务、打卡、奖励和礼品记录都保存在当前设备。换设备时，导出完整家庭备份，再到新设备导入即可。</Txt>
      <View style={[common.wrap, { marginTop: 19 }]}><Button label={busy ? '处理中…' : '导出完整备份'} icon="download" onPress={onExport} disabled={busy} /><Button label="从备份导入" icon="upload" variant="secondary" onPress={onImport} disabled={busy} /></View>
      <View style={[common.hint, { marginTop: 18, backgroundColor: theme.yellowLight }]}><Txt size={12} color="#A18B5F">请定期导出备份。卸载 App 或清理浏览器数据可能丢失记录。备份包含孩子名字、全部记录及家长密码摘要，请保存在私人位置。导入将替换当前记录，不会自动合并。</Txt></View>
    </Card>
    <View style={{ alignItems: 'center', gap: 5, paddingVertical: 8 }}><Txt size={14} weight="700" color={theme.purple}>星伴 · StarBuddy</Txt><Txt size={11} color={theme.subtle}>版本 1.0.0 · 陪伴每一个小小的成长</Txt></View>
  </View>;
}
