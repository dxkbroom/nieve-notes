import { For, Match, Show, Switch } from 'solid-js'
import type { Block } from '~/lib/content'
import { StatusBoard } from '../StatusBoard'
import { Callout, Details, Flow, LinkGrid, Stats, Tabs } from './basics'
import { DataTable, Decisions, Entries, MdTable, MergeTimeline, QCards, StackTable, TaskCards, Timeline } from './data'
import type { State } from '~/lib/status-data'

type Ui = Extract<Block, { t: 'ui' }>

/** One embedded component, picked by the name in the ```ui fence. */
export function UiBlock(props: { block: Ui }) {
  const d = () => props.block.data as any
  return (
    <Switch fallback={<Callout type="warning" title={'Unknown component: ' + props.block.name} html="" />}>
      <Match when={d()?.error}>
        <Callout type="warning" title={'ui ' + props.block.name} html={'<p>' + d().error + '</p>'} />
      </Match>
      <Match when={props.block.name === 'stats'}>
        <Stats items={d().items} />
      </Match>
      <Match when={props.block.name === 'callout'}>
        <Callout type={d().type} title={d().title} html={d().html} />
      </Match>
      <Match when={props.block.name === 'details'}>
        <Details summary={d().summary} html={d().html} open={d().open} tag={d().tag} tone={d().tone} />
      </Match>
      <Match when={props.block.name === 'tabs'}>
        <Tabs tabs={d().tabs} />
      </Match>
      <Match when={props.block.name === 'links'}>
        <LinkGrid items={d().items} />
      </Match>
      <Match when={props.block.name === 'flow'}>
        <Flow steps={d().steps} vertical={d().vertical} />
      </Match>
      <Match when={props.block.name === 'timeline'}>
        <Timeline items={d().items} />
      </Match>
      <Match when={props.block.name === 'table'}>
        <MdTable head={d().head} rows={d().rows} sortable={d().sortable} filter={d().filter} />
      </Match>
      <Match when={props.block.name === 'decisions'}>
        <Decisions cards={d().cards} groupByDate={d().groupByDate} />
      </Match>
      <Match when={props.block.name === 'merge-timeline'}>
        <MergeTimeline batch={d().batch} />
      </Match>
      <Match when={props.block.name === 'task-cards'}>
        <TaskCards state={d().state as State} />
      </Match>
      <Match when={props.block.name === 'stack-table'}>
        <StackTable />
      </Match>
      <Match when={props.block.name === 'status-board'}>
        <StatusBoard />
      </Match>
      <Match when={props.block.name === 'sections'}>
        <Show when={d().variant === 'log'} fallback={<QCards items={d().items} render={(b) => <Blocks blocks={b} />} />}>
          <Entries items={d().items} render={(b) => <Blocks blocks={b} />} />
        </Show>
      </Match>
    </Switch>
  )
}

/** A page body: rendered markdown chunks with components between them. */
export function Blocks(props: { blocks: Block[] }) {
  return (
    <For each={props.blocks}>
      {(b) => (
        <Show when={b.t === 'ui'} fallback={<div class="kb-prose" innerHTML={(b as { html: string }).html} />}>
          <div class="kb-block my-6">
            <UiBlock block={b as Ui} />
          </div>
        </Show>
      )}
    </For>
  )
}

export { DataTable }
