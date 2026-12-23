'use client'

import { useEffect, useState } from 'react'
import { ProjectGantt } from '@/components/project-management/ProjectGantt'
import { apiError, pmPlanningService, ProjectOption } from '@/services/pm-planning.service'

export default function GanttChartPage() {
  const [projects, setProjects] = useState<ProjectOption[]>([])
  const [selectedProjectId, setSelectedProjectId] = useState<string>('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    pmPlanningService
      .listProjects()
      .then((data) => {
        setProjects(data)
        if (data.length > 0) setSelectedProjectId(data[0].id)
      })
      .catch((e) => setError(apiError(e, 'Failed to load projects')))
  }, [])

  return (
    <div className="p-3 space-y-2">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Project Gantt Chart</h1>
          <p className="text-gray-500 mt-1">Drag bars to reschedule, drag progress to update; changes are saved</p>
        </div>
        <select
          value={selectedProjectId}
          onChange={(e) => setSelectedProjectId(e.target.value)}
          className="h-8 text-gray-700 hover:bg-gray-50 rounded border border-gray-300 px-2 text-sm"
        >
          {projects.map((project) => (
            <option key={project.id} value={project.id}>
              {project.name}
            </option>
          ))}
        </select>
      </div>
      {error && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>}
      {!error && projects.length === 0 && <div className="text-sm text-gray-500">No projects yet.</div>}
      {selectedProjectId && <ProjectGantt projectId={selectedProjectId} />}
    </div>
  )
}
