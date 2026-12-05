import React from 'react';
import {
  SELECTABLE_WAYPOINTS,
  type JointDynamicsResult,
  type PlanTrajectoryResult,
  type RoboticsScenarioInput,
  type SelectableWaypoint,
  type SolveIKResult,
  type WaypointId,
} from '../engine/roboticsEngine';
import type { Translations } from '../i18n/translations';

export interface KinematicTreePanelProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  dynamics: JointDynamicsResult;
  ikResult: SolveIKResult;
  trajectory: PlanTrajectoryResult;
  input: RoboticsScenarioInput;
  selectedJointIndex: number | null;
  onSelectJoint: (index: number | null) => void;
  activeWaypointId: WaypointId | null;
  onSelectWaypoint: (wp: SelectableWaypoint) => void;
  onStepNextWaypoint: () => void;
  onFocusObstacle: () => void;
  t: Translations;
}

const KinematicTreePanel: React.FC<KinematicTreePanelProps> = ({
  collapsed,
  onToggleCollapse,
  dynamics,
  ikResult,
  trajectory,
  input,
  selectedJointIndex,
  onSelectJoint,
  activeWaypointId,
  onSelectWaypoint,
  onStepNextWaypoint,
  onFocusObstacle,
  t,
}) => {
  if (collapsed) {
    return (
      <aside className="cad-rail-collapsed" aria-label={t.tree.title}>
        <button
          type="button"
          className="cad-rail-toggle-btn"
          onClick={onToggleCollapse}
          aria-label={t.tree.expand}
          title={t.tree.expand}
        >
          <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M6 3l5 5-5 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <span className="cad-rail-vertical-label">{t.tree.title}</span>
      </aside>
    );
  }

  return (
    <aside className="cad-left-tree" aria-label={t.tree.title}>
      <div className="cad-panel-head">
        <span className="cad-panel-title">{t.tree.title}</span>
        <button
          type="button"
          className="cad-icon-btn"
          onClick={onToggleCollapse}
          aria-label={t.tree.collapse}
          title={t.tree.collapse}
        >
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M10 3L5 8l5 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </div>

      <div className="cad-tree-scroll">
        {/* 1. 6-DOF Kinematic Chain Tree */}
        <div className="cad-tree-section">
          <div className="cad-tree-section-label">{t.tree.kinematicChain}</div>
          <ul className="cad-tree-list">
            {dynamics.joints.map((j, idx) => {
              const isSelected = selectedJointIndex === idx;
              const barColor =
                j.status === 'overload'
                  ? '#dc2626'
                  : j.status === 'elevated'
                    ? '#ea580c'
                    : '#2563eb';
              return (
                <li key={j.id}>
                  <button
                    type="button"
                    className={`cad-tree-item ${isSelected ? 'selected' : ''}`}
                    onClick={() => onSelectJoint(isSelected ? null : idx)}
                  >
                    <div className="cad-tree-item-top">
                      <span className="cad-tree-node-id">{j.id}</span>
                      <span className="cad-tree-node-val">{j.angleDeg.toFixed(1)} deg</span>
                    </div>
                    <div className="cad-tree-item-meta">
                      <span>{Math.abs(j.totalTorqueNm).toFixed(1)} Nm</span>
                      <span>{j.utilizationPct.toFixed(0)}%</span>
                    </div>
                    <div className="cad-mini-bar">
                      <div
                        className="cad-mini-bar-fill"
                        style={{
                          width: `${Math.min(100, Math.max(4, j.utilizationPct))}%`,
                          background: barColor,
                        }}
                      />
                    </div>
                  </button>
                </li>
              );
            })}
            <li>
              <div className="cad-tree-tcp-row">
                <span className="cad-tree-tcp-dot" />
                <div className="cad-tree-tcp-info">
                  <span className="cad-tree-node-id">{t.tree.tcpNode}</span>
                  <span className="cad-tree-tcp-coords">
                    [{ikResult.endEffectorPosition.map((c) => c.toFixed(2)).join(', ')}] m
                  </span>
                </div>
              </div>
            </li>
          </ul>
        </div>

        {/* 2. Teach-Pendant Waypoint Sequencer (WP-1..WP-6) */}
        <div className="cad-tree-section">
          <div className="cad-tree-section-row">
            <span className="cad-tree-section-label">{t.tree.waypointSequencer}</span>
            <button
              type="button"
              className="cad-mini-action-btn"
              onClick={onStepNextWaypoint}
            >
              {t.tree.nextWaypoint}
            </button>
          </div>
          <ul className="cad-tree-list">
            {SELECTABLE_WAYPOINTS.map((wp) => {
              const active = activeWaypointId === wp.id;
              return (
                <li key={wp.id}>
                  <button
                    type="button"
                    className={`cad-tree-wp-btn ${active ? 'active' : ''}`}
                    onClick={() => onSelectWaypoint(wp)}
                  >
                    <span className="cad-tree-wp-name">{t.viewport.waypoints[wp.id]}</span>
                    <span className="cad-tree-wp-xyz">
                      {wp.position[0].toFixed(2)}, {wp.position[1].toFixed(2)}, {wp.position[2].toFixed(2)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        {/* 3. Workcell Collision Obstacle Envelope */}
        <div className="cad-tree-section">
          <div className="cad-tree-section-label">{t.tree.obstaclesSection}</div>
          <button
            type="button"
            className={`cad-tree-obs-btn ${trajectory.collisionFree ? 'safe' : 'danger'}`}
            onClick={onFocusObstacle}
          >
            <div className="cad-tree-item-top">
              <span className="cad-tree-node-id">{t.tree.obstaclePylon}</span>
              <span className={`cad-tree-pill ${trajectory.collisionFree ? 'safe' : 'danger'}`}>
                {trajectory.collisionFree ? t.tree.clearState : t.tree.intrusionState}
              </span>
            </div>
            <div className="cad-tree-item-meta">
              <span>
                R {(input.obstacleRadiusM * 1000).toFixed(0)}+{(input.safetyMarginM * 1000).toFixed(0)}mm
              </span>
              <span>CLR {(trajectory.minClearanceM * 1000).toFixed(1)}mm</span>
            </div>
          </button>
        </div>
      </div>
    </aside>
  );
};

export default KinematicTreePanel;
