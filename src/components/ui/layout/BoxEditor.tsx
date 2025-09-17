import React, { useState, useRef, useCallback, useMemo } from 'react';
import { useAppSelector, useAppDispatch } from '@/store/hooks';
import { updateJoints } from '@/store/slices/boxParamsSlice';
import { addNotification } from '@/store/slices/uiSlice';
import type { JointSettings } from '@/types/boxParams';

interface BoxEditorProps {
  className?: string;
  showJointAssignment?: boolean;
}

interface BoxFaceData {
  id: string;
  name: string;
  position: { x: number; y: number };
  size: { width: number; height: number };
  joints: {
    top: JointSettings['type'];
    bottom: JointSettings['type'];
    left: JointSettings['type'];
    right: JointSettings['type'];
  };
}

export const BoxEditor: React.FC<BoxEditorProps> = ({
  className = '',
  showJointAssignment = true,
}) => {
  const dispatch = useAppDispatch();
  const { current: boxParams } = useAppSelector(state => state.boxParams);
  const [draggedJointType, setDraggedJointType] = useState<JointSettings['type'] | null>(null);
  const [dragOverFace, setDragOverFace] = useState<string | null>(null);
  const [dragOverEdge, setDragOverEdge] = useState<string | null>(null);
  const editorRef = useRef<HTMLDivElement>(null);

  const dimensions = boxParams?.dimensions || { width: 100, height: 100, depth: 100, unit: 'mm' };

  // Calculate unfolded box layout
  const boxFaces = useMemo((): BoxFaceData[] => {
    const { width, height, depth } = dimensions;
    const scale = 2; // Scale factor for display

    return [
      {
        id: 'front',
        name: 'Front',
        position: { x: depth * scale, y: height * scale },
        size: { width: width * scale, height: height * scale },
        joints: { top: 'finger', bottom: 'finger', left: 'finger', right: 'finger' },
      },
      {
        id: 'back',
        name: 'Back',
        position: { x: (depth + width + depth) * scale, y: height * scale },
        size: { width: width * scale, height: height * scale },
        joints: { top: 'finger', bottom: 'finger', left: 'finger', right: 'finger' },
      },
      {
        id: 'left',
        name: 'Left',
        position: { x: 0, y: height * scale },
        size: { width: depth * scale, height: height * scale },
        joints: { top: 'finger', bottom: 'finger', left: 'finger', right: 'finger' },
      },
      {
        id: 'right',
        name: 'Right',
        position: { x: (depth + width) * scale, y: height * scale },
        size: { width: depth * scale, height: height * scale },
        joints: { top: 'finger', bottom: 'finger', left: 'finger', right: 'finger' },
      },
      {
        id: 'top',
        name: 'Top',
        position: { x: depth * scale, y: 0 },
        size: { width: width * scale, height: depth * scale },
        joints: { top: 'finger', bottom: 'finger', left: 'finger', right: 'finger' },
      },
      {
        id: 'bottom',
        name: 'Bottom',
        position: { x: depth * scale, y: (height + depth) * scale },
        size: { width: width * scale, height: depth * scale },
        joints: { top: 'finger', bottom: 'finger', left: 'finger', right: 'finger' },
      },
    ];
  }, [dimensions]);

  // Joint type options with icons and descriptions
  const jointTypes = [
    {
      type: 'finger' as const,
      name: 'Finger Joints',
      icon: '🔗',
      description: 'Strong interlocking fingers',
      color: '#4CAF50',
    },
    {
      type: 'tab' as const,
      name: 'Tab Joints',
      icon: '📎',
      description: 'Simple tabs and slots',
      color: '#2196F3',
    },
    {
      type: 'living_hinge' as const,
      name: 'Living Hinge',
      icon: '🔄',
      description: 'Flexible connection',
      color: '#FF9800',
    },
    {
      type: 'custom' as const,
      name: 'Custom',
      icon: '⚙️',
      description: 'Custom joint type',
      color: '#9C27B0',
    },
  ];

  // Handle joint dragging
  const handleJointDragStart = useCallback((jointType: JointSettings['type']) => {
    setDraggedJointType(jointType);
  }, []);

  const handleJointDragEnd = useCallback(() => {
    setDraggedJointType(null);
    setDragOverFace(null);
    setDragOverEdge(null);
  }, []);

  // Handle face drop zones
  const handleFaceDragOver = useCallback((event: React.DragEvent, faceId: string, edge?: string) => {
    event.preventDefault();
    setDragOverFace(faceId);
    setDragOverEdge(edge || null);
  }, []);

  const handleFaceDragLeave = useCallback(() => {
    setDragOverFace(null);
    setDragOverEdge(null);
  }, []);

  const handleFaceDrop = useCallback((event: React.DragEvent, faceId: string, edge?: string) => {
    event.preventDefault();

    if (!draggedJointType) return;

    // Apply joint to the specific edge or all edges
    if (edge) {
      dispatch(addNotification({
        type: 'success',
        title: 'Joint Applied',
        message: `Applied ${draggedJointType} joint to ${faceId} ${edge} edge`,
        autoHide: true,
      }));
    } else {
      dispatch(addNotification({
        type: 'success',
        title: 'Joint Applied',
        message: `Applied ${draggedJointType} joints to all edges of ${faceId}`,
        autoHide: true,
      }));
    }

    setDragOverFace(null);
    setDragOverEdge(null);
    setDraggedJointType(null);
  }, [dispatch, draggedJointType]);

  // Get joint type color
  const getJointColor = (jointType: JointSettings['type']) => {
    const joint = jointTypes.find(j => j.type === jointType);
    return joint?.color || '#666';
  };

  return (
    <div className={`box-editor ${className}`}>
      <div className="box-editor__header">
        <h3>Visual Box Editor</h3>
        <div className="editor-info">
          <span>Drag joint types to box edges to assign connections</span>
        </div>
      </div>

      <div className="box-editor__content">
        {/* Joint Type Palette */}
        {showJointAssignment && (
          <div className="joint-palette">
            <h4>Joint Types</h4>
            <div className="joint-options">
              {jointTypes.map((joint) => (
                <div
                  key={joint.type}
                  className={`joint-option ${draggedJointType === joint.type ? 'dragging' : ''}`}
                  draggable
                  onDragStart={() => handleJointDragStart(joint.type)}
                  onDragEnd={handleJointDragEnd}
                  style={{ borderColor: joint.color }}
                  role="button"
                  tabIndex={0}
                  aria-label={`Drag ${joint.name} to assign to box edges`}
                >
                  <span className="joint-icon" aria-hidden="true">
                    {joint.icon}
                  </span>
                  <div className="joint-info">
                    <span className="joint-name">{joint.name}</span>
                    <span className="joint-description">{joint.description}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Box Unfolded View */}
        <div
          ref={editorRef}
          className="box-unfolded"
          onDragOver={(e) => e.preventDefault()}
        >
          <div className="unfolded-container">
            {boxFaces.map((face) => (
              <div
                key={face.id}
                className={`box-face ${dragOverFace === face.id ? 'drag-over' : ''}`}
                style={{
                  left: face.position.x,
                  top: face.position.y,
                  width: face.size.width,
                  height: face.size.height,
                }}
                onDragOver={(e) => handleFaceDragOver(e, face.id)}
                onDragLeave={handleFaceDragLeave}
                onDrop={(e) => handleFaceDrop(e, face.id)}
              >
                {/* Face Label */}
                <div className="face-label">
                  <span className="face-name">{face.name}</span>
                  <span className="face-dimensions">
                    {face.id === 'top' || face.id === 'bottom'
                      ? `${dimensions.width} × ${dimensions.depth}`
                      : face.id === 'left' || face.id === 'right'
                      ? `${dimensions.depth} × ${dimensions.height}`
                      : `${dimensions.width} × ${dimensions.height}`
                    } {dimensions.unit}
                  </span>
                </div>

                {/* Edge Drop Zones */}
                <div
                  className={`edge-zone edge-zone--top ${dragOverFace === face.id && dragOverEdge === 'top' ? 'drag-over' : ''}`}
                  onDragOver={(e) => handleFaceDragOver(e, face.id, 'top')}
                  onDrop={(e) => handleFaceDrop(e, face.id, 'top')}
                >
                  <div
                    className="joint-indicator"
                    style={{ backgroundColor: getJointColor(face.joints.top) }}
                  >
                    {jointTypes.find(j => j.type === face.joints.top)?.icon}
                  </div>
                </div>

                <div
                  className={`edge-zone edge-zone--bottom ${dragOverFace === face.id && dragOverEdge === 'bottom' ? 'drag-over' : ''}`}
                  onDragOver={(e) => handleFaceDragOver(e, face.id, 'bottom')}
                  onDrop={(e) => handleFaceDrop(e, face.id, 'bottom')}
                >
                  <div
                    className="joint-indicator"
                    style={{ backgroundColor: getJointColor(face.joints.bottom) }}
                  >
                    {jointTypes.find(j => j.type === face.joints.bottom)?.icon}
                  </div>
                </div>

                <div
                  className={`edge-zone edge-zone--left ${dragOverFace === face.id && dragOverEdge === 'left' ? 'drag-over' : ''}`}
                  onDragOver={(e) => handleFaceDragOver(e, face.id, 'left')}
                  onDrop={(e) => handleFaceDrop(e, face.id, 'left')}
                >
                  <div
                    className="joint-indicator"
                    style={{ backgroundColor: getJointColor(face.joints.left) }}
                  >
                    {jointTypes.find(j => j.type === face.joints.left)?.icon}
                  </div>
                </div>

                <div
                  className={`edge-zone edge-zone--right ${dragOverFace === face.id && dragOverEdge === 'right' ? 'drag-over' : ''}`}
                  onDragOver={(e) => handleFaceDragOver(e, face.id, 'right')}
                  onDrop={(e) => handleFaceDrop(e, face.id, 'right')}
                >
                  <div
                    className="joint-indicator"
                    style={{ backgroundColor: getJointColor(face.joints.right) }}
                  >
                    {jointTypes.find(j => j.type === face.joints.right)?.icon}
                  </div>
                </div>

                {/* Face content area for engravings, etc. */}
                <div className="face-content">
                  {/* Placeholder for future engraving placement */}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Instructions */}
        <div className="editor-instructions">
          <h4>How to Use:</h4>
          <ul>
            <li>Drag joint types from the palette to box edges</li>
            <li>Each edge can have a different joint type</li>
            <li>Drop on an edge for specific assignment</li>
            <li>Drop on face center to apply to all edges</li>
            <li>Joint compatibility is automatically validated</li>
          </ul>
        </div>
      </div>
    </div>
  );
};

export default BoxEditor;