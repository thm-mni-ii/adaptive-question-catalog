import { ref, computed, type Ref } from 'vue'
import * as vNG from 'v-network-graph'
import { ForceLayout } from 'v-network-graph/lib/force-layout'
import type { ForceNodeDatum, ForceEdgeDatum } from 'v-network-graph/lib/layouts/force'
import type { Competency, Question } from '@/model/types'
import { competencyGraphPalette } from '@/plugins/vuetify'
import { getCourseById } from '@/composables/course.mock'
import { getQuestionCompetencyIds } from '@/composables/qMatrix'

interface Course {
  id: string
  name: string
  description: string
}

export interface CompetencyGraphNodeData {
  name: string
  type: string
  color: string
  radius: number
  data: Course | Competency | Question
}

export interface CompetencyGraphEdgeData {
  source: string
  target: string
  color?: string
  width?: number
}

/** Ab dieser Zoomstufe ist genug Platz für die Namen aller Unterkompetenzen. */
const SUB_LABEL_ZOOM = 0.8

/**
 * Kurs und Hauptkompetenzen sind immer beschriftet. Unterkompetenzen kommen beim
 * Hineinzoomen dazu oder wenn sie selbst aktiv sind (ausgewählt oder unter dem
 * Mauszeiger), Aufgaben nur, wenn sie aktiv sind.
 */
function isGraphLabelVisible(
  node: CompetencyGraphNodeData,
  zoomLevel: number,
  activeNodeIds: (string | null)[]
): boolean {
  if (node.type === 'course' || node.type === 'competency-root') return true
  if (activeNodeIds.includes(node.data.id)) return true
  return node.type !== 'question' && zoomLevel >= SUB_LABEL_ZOOM
}

// Startpositionen entsprechen den Zielabständen der Simulation, sonst verhaken sich
// die Äste nahe am Kurs und überlagern sich.
const BASE_R = 170
const STEP_R = 80
const Q_OFFSET = 30

const NARROW_LABEL_LENGTH = 16

/**
 * Die Beschriftungen sind breit und flach, auf einem Kreis lägen sie übereinander.
 * Der Graph wird deshalb in die Breite gezogen, in schmalen Ansichten in die Höhe.
 */
const graphStretch = (narrow: boolean) =>
  narrow
    ? { x: 1.15, y: 1.7 }
    : { x: Math.min(2.7, Math.max(1.4, (window.innerWidth - 40) / 420)), y: 1 }

function cloneCompetency(competency: Competency): Competency {
  return {
    ...competency,
    prerequisites: competency.prerequisites?.map((prerequisite) => ({
      ...prerequisite
    }))
  }
}

function cloneQuestion(question: Question): Question {
  return {
    ...question,
    competencyIds: [...question.competencyIds],
    competencyLinks: question.competencyLinks?.map((link) => ({
      ...link
    }))
  }
}

export function useCompetencyGraph(
  initialCompetencies: Competency[],
  initialQuestions: Question[],
  options: {
    /** Eigene Farbe je Kompetenz, zum Beispiel für den Lernstand. */
    competencyColor?: (competency: Competency) => string | undefined
    /** Aus, wenn der Graph auf einer Seite liegt, die selbst gescrollt wird. */
    wheelZoom?: boolean
    /** Hochkant anordnen und lange Namen kürzen. */
    narrow?: Ref<boolean>
  } = {}
) {
  const course = ref<Course>({
    id: 'course1',
    name: 'Kurs',
    description: ''
  })

  const competencies = ref<Competency[]>(initialCompetencies.map(cloneCompetency))
  const questions = ref<Question[]>(initialQuestions.map(cloneQuestion))
  const selectedNodeId = ref<string | null>(course.value.id)
  const hoveredNodeId = ref<string | null>(null)
  const zoomLevel = ref(1)

  const getCompetency = (id: string): Competency | undefined =>
    competencies.value.find((c) => c.id === id)

  const rootCompetencies = computed(() =>
    competencies.value.filter((c) => !c.parentId || !getCompetency(c.parentId))
  )

  function getCompetencyDepth(compId: string): number {
    const comp = competencies.value.find((c) => c.id === compId)
    if (!comp?.parentId || !getCompetency(comp.parentId)) return 0
    return 1 + getCompetencyDepth(comp.parentId)
  }

  const getMostSpecificCompetency = (compIds: string[]): string =>
    compIds.reduce((deepest, id) =>
      getCompetencyDepth(id) > getCompetencyDepth(deepest) ? id : deepest
    )

  const childCompetencies = (parentId: string): Competency[] =>
    competencies.value.filter((c) => c.parentId === parentId)

  const graphNodes = computed<Record<string, CompetencyGraphNodeData>>(() => {
    const nodes: Record<string, CompetencyGraphNodeData> = {}

    nodes[course.value.id] = {
      name: course.value.name,
      type: 'course',
      color: competencyGraphPalette.courseNode,
      radius: 17,
      data: course.value
    }

    competencies.value.forEach((c) => {
      const depth = getCompetencyDepth(c.id)
      const color = options.competencyColor?.(c) ?? competencyGraphPalette.accent

      nodes[c.id] = {
        name: c.name,
        type: depth === 0 ? 'competency-root' : 'competency-sub',
        color: color,
        radius: depth === 0 ? 12 : 10,
        data: c
      }
    })

    questions.value.forEach((q) => {
      const short = q.text.length > 28 ? q.text.slice(0, 28) + '…' : q.text
      nodes[q.id] = {
        name: short,
        type: 'question',
        color: competencyGraphPalette.questionNode,
        radius: 5,
        data: q
      }
    })

    return nodes
  })

  const graphEdges = computed<Record<string, CompetencyGraphEdgeData>>(() => {
    const edges: Record<string, CompetencyGraphEdgeData> = {}
    const competencyIds = new Set(competencies.value.map((competency) => competency.id))

    competencies.value
      .filter((c) => !c.parentId || !competencyIds.has(c.parentId))
      .forEach((c) => {
        edges[`e-course-${c.id}`] = {
          source: course.value.id,
          target: c.id,
          color: competencyGraphPalette.edgeFocus,
          width: 2
        }
      })

    competencies.value
      .filter((c) => c.parentId && competencyIds.has(c.parentId))
      .forEach((c) => {
        edges[`e-${c.parentId}-${c.id}`] = {
          source: c.parentId!,
          target: c.id,
          color: competencyGraphPalette.edgeFocus,
          width: 1.5
        }
      })

    questions.value.forEach((q) => {
      const qCompIds = getQuestionCompetencyIds(q)
      if (qCompIds.length === 0) {
        return
      }

      qCompIds.forEach((competencyId) => {
        if (!competencyIds.has(competencyId)) return
        edges[`e-${competencyId}-${q.id}`] = {
          source: competencyId,
          target: q.id,
          color: competencyGraphPalette.edgeDefault,
          width: 1
        }
      })
    })

    return edges
  })

  function layoutCompetencyRecursive(
    compId: string,
    parentPos: { x: number; y: number } | null,
    parentAngle: number,
    sectorWidth: number,
    positions: Record<string, { x: number; y: number }>
  ) {
    positions[compId] = {
      x: parentPos?.x ?? 0,
      y: parentPos?.y ?? 0
    }

    const children = childCompetencies(compId)
    if (children.length === 0) return

    const spread = Math.min(sectorWidth * 0.75, children.length * 0.38)

    children.forEach((child, ci) => {
      const childAngle =
        children.length > 1
          ? parentAngle - spread / 2 + (spread * ci) / (children.length - 1)
          : parentAngle

      const currentPos = positions[compId]
      const childPos = {
        x: currentPos.x + STEP_R * Math.cos(childAngle),
        y: currentPos.y + STEP_R * Math.sin(childAngle)
      }

      layoutCompetencyRecursive(child.id, childPos, childAngle, spread / children.length, positions)
    })
  }

  const layouts = computed((): vNG.Layouts => {
    const nodes: Record<string, any> = {}

    nodes[course.value.id] = { x: 0, y: 0, fixed: true }

    const rootComps = rootCompetencies.value
    const stretch = graphStretch(options.narrow?.value ?? false)
    rootComps.forEach((rc, ri) => {
      const angle = (ri / rootComps.length) * 2 * Math.PI - Math.PI / 2
      const sector = (2 * Math.PI) / rootComps.length
      const rootPos = {
        x: BASE_R * stretch.x * Math.cos(angle),
        // Schmal lägen Nachbarn auf gleicher Höhe mit ihren Namen übereinander.
        y: BASE_R * stretch.y * Math.sin(angle) * (options.narrow?.value && ri % 2 ? 0.82 : 1)
      }
      layoutCompetencyRecursive(rc.id, rootPos, angle, sector, nodes)
    })

    const maxDepth = Math.max(...competencies.value.map((c) => getCompetencyDepth(c.id)))
    const questionR = BASE_R + maxDepth * STEP_R + Q_OFFSET

    const compQMap = new Map<string, Question[]>()
    questions.value.forEach((q) => {
      const qCompIds = getQuestionCompetencyIds(q)
      if (qCompIds.length === 0) {
        return
      }

      const pCompId = getMostSpecificCompetency(qCompIds)
      if (!compQMap.has(pCompId)) compQMap.set(pCompId, [])
      compQMap.get(pCompId)!.push(q)
    })

    compQMap.forEach((qs, compId) => {
      const compPos = nodes[compId]
      if (!compPos) return
      const baseAngle = Math.atan2(compPos.y, compPos.x)
      const spread = Math.min(0.38, (qs.length - 1) * 0.22)
      qs.forEach((q, qi) => {
        const qAngle =
          qs.length > 1 ? baseAngle - spread / 2 + (spread * qi) / (qs.length - 1) : baseAngle
        nodes[q.id] = {
          x: questionR * stretch.x * Math.cos(qAngle),
          y: questionR * stretch.y * Math.sin(qAngle)
        }
      })
    })

    return { nodes }
  })

  const configs = vNG.defineConfigs<CompetencyGraphNodeData, CompetencyGraphEdgeData>({
    view: {
      onBeforeInitialDisplay: async () => {
        return new Promise((resolve) => setTimeout(resolve, 400))
      },
      autoPanAndZoomOnLoad: 'fit-content',
      mouseWheelZoomEnabled: options.wheelZoom ?? true,
      // Oben liegen die Schaltflächen über dem Graphen.
      fitContentMargin: { top: 64, left: '6%', right: '6%', bottom: 40 },
      layoutHandler: new ForceLayout({
        positionFixedByDrag: false,
        positionFixedByClickWithAltKey: true,
        createSimulation: (d3, nodes, edges) => {
          const forceLink = d3.forceLink<ForceNodeDatum, ForceEdgeDatum>(edges).id((d: any) => d.id)
          const nodeOf = (end: unknown) =>
            graphNodes.value[typeof end === 'string' ? end : (end as ForceNodeDatum).id]
          const linkDistance = (edge: ForceEdgeDatum) =>
            nodeOf(edge.target)?.type === 'question' ? Q_OFFSET : STEP_R
          // Hauptkompetenzen hält ihr Platz auf der Ellipse, nicht der Abstand zum Kurs.
          const linkStrength = (edge: ForceEdgeDatum) =>
            nodeOf(edge.source)?.type === 'course' ? 0 : 1
          const home = layouts.value.nodes ?? {}
          const homeStrength = (node: ForceNodeDatum) =>
            nodeOf(node.id)?.type === 'competency-root' ? 0.6 : 0
          const simulation = d3
            .forceSimulation(nodes)
            .force('edge', forceLink.distance(linkDistance).strength(linkStrength))
            .force(
              'x',
              d3.forceX<ForceNodeDatum>((node: ForceNodeDatum) => home[node.id]?.x ?? 0).strength(homeStrength)
            )
            .force(
              'y',
              d3.forceY<ForceNodeDatum>((node: ForceNodeDatum) => home[node.id]?.y ?? 0).strength(homeStrength)
            )
            // Aufgaben stoßen nur schwach ab: Sie sind in der Überzahl und würden sonst
            // die Äste der Hauptkompetenzen ineinanderschieben.
            .force(
              'charge',
              d3
                .forceManyBody()
                .strength((d: any) => (nodeOf(d)?.type === 'question' ? -60 : -400))
            )
            .force(
              'collide',
              d3.forceCollide().radius((d: any) => (nodeOf(d)?.radius ?? 0) + 15)
            )
            .force('center', d3.forceCenter().strength(0.05))
            .alphaMin(0.001)

          simulation.tick(50)
          return simulation
        }
      })
    },
    node: {
      selectable: 1,
      normal: {
        color: (n) => n.color,
        radius: (n) => n.radius
      },
      hover: {
        color: (n) => n.color
      },
      label: {
        text: (n) =>
          options.narrow?.value && n.name.length > NARROW_LABEL_LENGTH
            ? `${n.name.slice(0, NARROW_LABEL_LENGTH - 1).trimEnd()}…`
            : n.name,
        visible: (n) =>
          isGraphLabelVisible(n, zoomLevel.value, [selectedNodeId.value, hoveredNodeId.value]),
        direction: 'south',
        background: {
          visible: true,
          color: competencyGraphPalette.labelBackground,
          padding: {
            vertical: 2,
            horizontal: 6
          },
          borderRadius: 4
        },
        fontSize: (n) =>
          n.type === 'course' ? 13 : n.type?.startsWith('competency-root') ? 12 : 10,
        color: competencyGraphPalette.textPrimary
      }
    },
    edge: {
      normal: {
        color: (e) => e.color ?? competencyGraphPalette.edgeDefault,
        width: (e) => e.width ?? 1.5
      }
    }
  })

  const eventHandlers: vNG.EventHandlers = {
    'node:click': ({ node }) => {
      selectedNodeId.value = node
    },
    // Ein Klick ins Leere schließt die Details.
    'view:click': () => selectCourse(),
    'node:pointerover': ({ node }) => {
      hoveredNodeId.value = node
    },
    'node:pointerout': () => {
      hoveredNodeId.value = null
    }
  }

  const selectedNode = computed(() =>
    selectedNodeId.value ? graphNodes.value[selectedNodeId.value] : null
  )

  const setGraphData = (
    courseId: string,
    newCompetencies: Competency[],
    newQuestions: Question[]
  ) => {
    const previousSelection = selectedNodeId.value
    course.value = { id: courseId, name: getCourseById(courseId)?.name ?? `Kurs ${courseId}`, description: '' }
    competencies.value = newCompetencies.map(cloneCompetency)
    questions.value = newQuestions.map(cloneQuestion)
    const availableNodeIds = new Set([
      courseId,
      ...competencies.value.map((competency) => competency.id),
      ...questions.value.map((question) => question.id)
    ])
    selectedNodeId.value =
      previousSelection && availableNodeIds.has(previousSelection) ? previousSelection : courseId
  }

  const selectCourse = () => {
    selectedNodeId.value = course.value.id
  }

  return {
    course,
    competencies,
    questions,
    selectedNodeId,
    zoomLevel,
    selectedNode,
    graphNodes,
    graphEdges,
    layouts,
    configs,
    eventHandlers,
    getCompetency,
    selectCourse,
    setGraphData
  }
}
