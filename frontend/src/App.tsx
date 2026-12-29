import React, { useState } from "react";
import { Project } from "./models/Project.js";
import { Header } from "./views/components/Header.js";
import { Sidebar, ActiveTab } from "./views/components/Sidebar.js";
import { ProjectModal } from "./views/components/ProjectModal.js";
import { TaskPlannerView } from "./views/TaskPlannerView.js";
import { MyTasksView } from "./views/MyTasksView.js";
import { ProjectContextView } from "./views/ProjectContextView.js";
import { useProjectContextViewModel } from "./viewmodels/useProjectContextViewModel.js";
import { useAppViewModel } from "./viewmodels/useAppViewModel.js";
import styles from "./App.module.css";

/**
 * Root application shell connecting navigation, active project context,
 * runtime health indicators, and project creation/editing dialog.
 */
export const App: React.FC = () => {
  const { state: appState } = useAppViewModel();
  const projectViewModel = useProjectContextViewModel();
  const { state: projectState, actions: projectActions } = projectViewModel;

  const [activeTab, setActiveTab] = useState<ActiveTab>("plan_tasks");
  const [isProjectModalOpen, setIsProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);

  const openCreateModal = () => {
    setEditingProject(null);
    setIsProjectModalOpen(true);
  };

  const openEditModal = (project: Project) => {
    setEditingProject(project);
    setIsProjectModalOpen(true);
  };

  const closeProjectModal = () => {
    setIsProjectModalOpen(false);
    setEditingProject(null);
  };

  return (
    <div className={styles.appContainer}>
      <Header
        projects={projectState.projects}
        selectedProject={projectState.selectedProject}
        health={appState.health}
        onSelectProject={projectActions.selectProject}
        onOpenCreateProjectModal={openCreateModal}
      />

      <div className={styles.bodyLayout}>
        <Sidebar
          activeTab={activeTab}
          onTabChange={setActiveTab}
          onQuickPlanPrompt={() => setActiveTab("plan_tasks")}
        />

        <main role="main" className={styles.mainContent} tabIndex={-1}>
          {activeTab === "plan_tasks" && (
            <TaskPlannerView
              selectedProject={projectState.selectedProject}
              isDryRun={Boolean(appState.health?.dryRun)}
              onOpenCreateProjectModal={openCreateModal}
              onOpenContextTab={() => setActiveTab("project_context")}
            />
          )}

          {activeTab === "my_tasks" && (
            <MyTasksView selectedProject={projectState.selectedProject} />
          )}

          {activeTab === "project_context" && (
            <ProjectContextView
              viewModel={projectViewModel}
              onOpenCreateProjectModal={openCreateModal}
              onOpenEditProjectModal={openEditModal}
            />
          )}
        </main>
      </div>

      <ProjectModal
        isOpen={isProjectModalOpen}
        editingProject={editingProject}
        onClose={closeProjectModal}
        onSubmit={projectActions.createNewProject}
        onUpdate={projectActions.updateProjectDetails}
      />
    </div>
  );
};

export default App;
