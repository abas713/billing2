import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  APIProvider,
  Map as GoogleMap,
  AdvancedMarker,
  InfoWindow,
  useAdvancedMarkerRef,
  useMap,
} from '@vis.gl/react-google-maps';
import {
  Plus,
  Cable,
  MousePointer2,
  MapPin,
  Trash2,
  Pencil,
  Crosshair,
  Maximize2,
  Layers,
  Database,
  AlertTriangle,
  X,
  User,
  Ban,
  CheckCircle,
  Search,
  LocateFixed,
} from 'lucide-react';
import type {
  Branch,
  Customer,
  FtthLink,
  FtthLinkStatus,
  FtthLinkType,
  FtthNode,
  FtthNodeStatus,
  FtthNodeType,
  GenieAcsDevice,
  Invoice,
} from '../lib/types';
import { formatDbm, formatRupiah } from '../lib/format';
import {
  BTN_DANGER,
  BTN_PRIMARY,
  BTN_SECONDARY,
  EmptyState,
  INPUT_CLASS,
  LABEL_CLASS,
  Modal,
  PageHeading,
  StatusText,
} from './ui';

interface FtthMapViewProps {
  nodes: FtthNode[];
  links: FtthLink[];
  customers: Customer[];
  invoices: Invoice[];
  cpes: GenieAcsDevice[];
  branches: Branch[];
  selectedBranchId: string;
  canManage: boolean;
  canIsolate: boolean;
  initialFocusCustomerId?: string | null;
  onClearInitialFocusCustomer?: () => void;
  onSaveNode: (
    payload: Omit<FtthNode, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>,
    existingId?: string,
  ) => Promise<void>;
  onDeleteNode: (id: string) => Promise<void>;
  onSaveLink: (
    payload: Omit<FtthLink, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>,
    existingId?: string,
  ) => Promise<void>;
  onDeleteLink: (id: string) => Promise<void>;
  onSaveCustomerLocation: (customerId: string, lat: number, lng: number) => Promise<void>;
  onToggleCustomerStatus: (customer: Customer, nextStatus: 'active' | 'isolated') => Promise<void>;
  onSeedSample: (branchId: string) => Promise<void>;
  onSeedCustomerCoords: () => Promise<void>;
}

const DEFAULT_CENTER = { lat: -6.1865, lng: 106.824 };

const NODE_TYPE_META: Record<
  FtthNodeType,
  { label: string; short: string; bg: string; border: string; defaultCap: number; defaultSplitter: string }
> = {
  olt: { label: 'OLT', short: 'OLT', bg: 'bg-[#0f4c81]', border: 'border-[#082f4f]', defaultCap: 16, defaultSplitter: 'N/A' },
  odc: { label: 'ODC', short: 'ODC', bg: 'bg-sky-700', border: 'border-sky-900', defaultCap: 144, defaultSplitter: '1:4' },
  odp: { label: 'ODP', short: 'ODP', bg: 'bg-emerald-600', border: 'border-emerald-800', defaultCap: 8, defaultSplitter: '1:8' },
  closure: { label: 'Closure / Tiang', short: 'CL', bg: 'bg-amber-600', border: 'border-amber-800', defaultCap: 24, defaultSplitter: 'N/A' },
  customer: { label: 'Titik ONT (Manual)', short: 'ONT', bg: 'bg-slate-700', border: 'border-slate-900', defaultCap: 1, defaultSplitter: 'N/A' },
};

const NODE_STATUS_META: Record<FtthNodeStatus, { label: string; tone: 'success' | 'warning' | 'danger' | 'neutral' }> = {
  active: { label: 'Aktif', tone: 'success' },
  full: { label: 'Penuh', tone: 'warning' },
  maintenance: { label: 'Perawatan', tone: 'neutral' },
  los: { label: 'LOS / Gangguan', tone: 'danger' },
};

const LINK_TYPE_META: Record<FtthLinkType, { label: string; color: string; weight: number; defaultCore: number }> = {
  feeder: { label: 'Feeder', color: '#0f4c81', weight: 4, defaultCore: 48 },
  distribution: { label: 'Distribusi', color: '#0284c7', weight: 3, defaultCore: 12 },
  drop: { label: 'Drop Core', color: '#059669', weight: 2, defaultCore: 2 },
};

const LINK_STATUS_META: Record<FtthLinkStatus, { label: string; tone: 'success' | 'warning' | 'danger' }> = {
  active: { label: 'Normal', tone: 'success' },
  planned: { label: 'Rencana', tone: 'warning' },
  cut: { label: 'Putus (Cut)', tone: 'danger' },
};

type CustomerHealthKey = 'normal' | 'los' | 'isolated' | 'overdue' | 'unpaid' | 'pending';

const CUSTOMER_HEALTH_META: Record<
  CustomerHealthKey,
  { label: string; tone: 'success' | 'warning' | 'danger' | 'neutral'; bg: string; ring: string; badge: string }
> = {
  normal: { label: 'Normal / Online', tone: 'success', bg: 'bg-emerald-600', ring: 'border-emerald-900', badge: '' },
  los: { label: 'LOS / ONU Offline', tone: 'danger', bg: 'bg-red-600', ring: 'border-red-900 ring-2 ring-red-400', badge: '!' },
  isolated: { label: 'Terisolir', tone: 'danger', bg: 'bg-rose-700', ring: 'border-rose-950', badge: '×' },
  overdue: { label: 'Menunggak', tone: 'warning', bg: 'bg-amber-600', ring: 'border-amber-900', badge: 'Rp' },
  unpaid: { label: 'Belum Bayar', tone: 'warning', bg: 'bg-sky-600', ring: 'border-sky-900', badge: '' },
  pending: { label: 'Pending Instalasi', tone: 'neutral', bg: 'bg-slate-500', ring: 'border-slate-700', badge: '' },
};

function hasCoords(c: Customer): c is Customer & { lat: number; lng: number } {
  return (
    typeof c.lat === 'number' &&
    typeof c.lng === 'number' &&
    Number.isFinite(c.lat) &&
    Number.isFinite(c.lng)
  );
}

function calcHaversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

function formatDistance(meters: number): string {
  if (!Number.isFinite(meters) || meters <= 0) return '0 m';
  if (meters >= 1000) return `${(meters / 1000).toFixed(2)} km`;
  return `${Math.round(meters)} m`;
}

function sanitizeCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 48);
}

function shortCustomerName(name: string): string {
  const trimmed = name.trim();
  if (trimmed.length <= 14) return trimmed;
  return `${trimmed.slice(0, 12)}…`;
}

interface CustomerMonitorInfo {
  customer: Customer;
  cpe: GenieAcsDevice | null;
  latestInvoice: Invoice | null;
  health: CustomerHealthKey;
}

interface NodeFormState {
  branchId: string;
  code: string;
  name: string;
  nodeType: FtthNodeType;
  lat: string;
  lng: string;
  capacityPorts: string;
  usedPorts: string;
  splitter: string;
  rxPowerDbm: string;
  parentCode: string;
  status: FtthNodeStatus;
  notes: string;
}

interface LinkFormState {
  branchId: string;
  name: string;
  linkType: FtthLinkType;
  fromNodeId: string;
  toNodeId: string;
  coreCount: string;
  lengthMeters: string;
  status: FtthLinkStatus;
}

// --- Map Sub-components ---

function MapViewportController({
  focusTarget,
  fitTrigger,
  points,
  onClearFocus,
}: {
  focusTarget: { lat: number; lng: number; zoom?: number } | null;
  fitTrigger: number;
  points: { lat: number; lng: number }[];
  onClearFocus: () => void;
}) {
  const map = useMap();

  useEffect(() => {
    if (!map || !focusTarget) return;
    map.panTo({ lat: focusTarget.lat, lng: focusTarget.lng });
    if (focusTarget.zoom) map.setZoom(focusTarget.zoom);
    onClearFocus();
  }, [map, focusTarget, onClearFocus]);

  useEffect(() => {
    if (!map || fitTrigger === 0 || points.length === 0) return;
    if (points.length === 1) {
      map.panTo(points[0]);
      map.setZoom(16);
      return;
    }
    const bounds = new google.maps.LatLngBounds();
    points.forEach((pt) => bounds.extend(pt));
    map.fitBounds(bounds, 64);
  }, [map, fitTrigger, points]);

  return null;
}

function FiberLinksLayer({
  links,
  nodeById,
  selectedLinkId,
  onSelectLink,
}: {
  links: FtthLink[];
  nodeById: globalThis.Map<string, FtthNode>;
  selectedLinkId: string | null;
  onSelectLink: (linkId: string) => void;
}) {
  const map = useMap();
  const polylinesRef = useRef<google.maps.Polyline[]>([]);

  useEffect(() => {
    if (!map) return;

    polylinesRef.current.forEach((pl) => pl.setMap(null));
    polylinesRef.current = [];

    const created: google.maps.Polyline[] = [];

    links.forEach((link) => {
      const from = nodeById.get(link.fromNodeId);
      const to = nodeById.get(link.toNodeId);
      if (!from || !to) return;

      const meta = LINK_TYPE_META[link.linkType];
      const isSelected = selectedLinkId === link.id;
      const isCut = link.status === 'cut';
      const isPlanned = link.status === 'planned';

      const strokeColor = isCut ? '#dc2626' : isPlanned ? '#d97706' : meta.color;
      const baseWeight = isSelected ? meta.weight + 2.5 : meta.weight;
      const dashed = isCut || isPlanned;

      const line = new google.maps.Polyline({
        path: [
          { lat: from.lat, lng: from.lng },
          { lat: to.lat, lng: to.lng },
        ],
        geodesic: true,
        strokeColor,
        strokeOpacity: dashed ? 0 : isSelected ? 1 : 0.88,
        strokeWeight: baseWeight,
        zIndex: isSelected ? 40 : isCut ? 30 : 10,
        icons: dashed
          ? [
              {
                icon: {
                  path: 'M 0,-1 0,1',
                  strokeOpacity: 1,
                  strokeColor,
                  scale: Math.max(2, Math.min(4, baseWeight)),
                },
                offset: '0',
                repeat: isCut ? '12px' : '10px',
              },
            ]
          : undefined,
        map,
      });

      line.addListener('click', () => {
        onSelectLink(link.id);
      });

      created.push(line);
    });

    polylinesRef.current = created;

    return () => {
      created.forEach((pl) => pl.setMap(null));
      polylinesRef.current = [];
    };
  }, [map, links, nodeById, selectedLinkId, onSelectLink]);

  return null;
}

function FtthMarkerItem({
  node,
  isSelected,
  isConnectSource,
  canManage,
  onSelect,
  onCloseInfo,
  onEdit,
  onDelete,
  onStartConnect,
}: {
  node: FtthNode;
  isSelected: boolean;
  isConnectSource: boolean;
  canManage: boolean;
  onSelect: (node: FtthNode) => void;
  onCloseInfo: () => void;
  onEdit: (node: FtthNode) => void;
  onDelete: (node: FtthNode) => void;
  onStartConnect: (node: FtthNode) => void;
}) {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const meta = NODE_TYPE_META[node.nodeType];
  const stMeta = NODE_STATUS_META[node.status];
  const isAlert = node.status === 'los';
  const isFull = node.status === 'full';
  const isMaint = node.status === 'maintenance';

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: node.lat, lng: node.lng }}
        title={`${node.code} — ${node.name}`}
        onClick={() => onSelect(node)}
        zIndex={isSelected || isConnectSource ? 65 : node.nodeType === 'olt' ? 50 : 25}
      >
        <div className="relative flex flex-col items-center cursor-pointer select-none group">
          <div
            className={`px-1.5 py-0.5 min-w-[34px] text-center rounded-md text-[10px] font-bold tracking-wide text-white border-2 shadow-sm transition-transform group-hover:scale-110 ${meta.bg} ${
              isConnectSource
                ? 'border-amber-300 dark:border-amber-800/80 ring-2 ring-amber-400 scale-110'
                : isAlert
                  ? 'border-red-500 ring-2 ring-red-400'
                  : isFull
                    ? 'border-amber-400'
                    : isMaint
                      ? 'border-dashed border-zinc-200 dark:border-zinc-800'
                      : meta.border
            }`}
          >
            {meta.short}
            {isAlert && <span className="ml-0.5 text-amber-200">!</span>}
          </div>
          <div
            className={`mt-0.5 px-1 py-0.2 rounded text-[9px] font-mono font-semibold leading-tight max-w-[92px] truncate border ${
              isSelected || isConnectSource
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white/95 dark:bg-zinc-900/95 text-zinc-800 dark:text-zinc-100 border-zinc-300 dark:border-zinc-700'
            }`}
          >
            {node.code}
          </div>
        </div>
      </AdvancedMarker>

      {isSelected && marker && (
        <InfoWindow anchor={marker} onCloseClick={onCloseInfo} maxWidth={290}>
          <div className="p-1 text-zinc-800 dark:text-zinc-100 font-sans min-w-[220px]">
            <div className="flex items-start justify-between gap-2 mb-1.5">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  {meta.label}
                </div>
                <div className="text-sm font-bold text-zinc-900 dark:text-zinc-50 leading-snug">{node.name}</div>
                <div className="font-mono text-[11px] text-teal-700 dark:text-teal-400 font-medium">{node.code}</div>
              </div>
              <StatusText tone={stMeta.tone} label={stMeta.label} />
            </div>

            <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] border-t border-zinc-200 dark:border-zinc-800 pt-2 mt-2">
              <div className="text-zinc-500 dark:text-zinc-400">Port Terpakai</div>
              <div className="font-mono tabular-nums text-right text-zinc-900 dark:text-zinc-50">
                {node.usedPorts} / {node.capacityPorts}
              </div>
              <div className="text-zinc-500 dark:text-zinc-400">Splitter</div>
              <div className="font-mono text-right text-zinc-900 dark:text-zinc-50">{node.splitter || '-'}</div>
              <div className="text-zinc-500 dark:text-zinc-400">Rx Optik</div>
              <div className="font-mono tabular-nums text-right text-zinc-900 dark:text-zinc-50">
                {formatDbm(node.rxPowerDbm)}
              </div>
              {node.parentCode && (
                <>
                  <div className="text-zinc-500 dark:text-zinc-400">Uplink / Induk</div>
                  <div className="font-mono text-right text-zinc-900 dark:text-zinc-50">{node.parentCode}</div>
                </>
              )}
              <div className="text-zinc-500 dark:text-zinc-400">Koordinat</div>
              <div className="font-mono tabular-nums text-right text-[10px] text-zinc-600 dark:text-zinc-400">
                {node.lat.toFixed(5)}, {node.lng.toFixed(5)}
              </div>
            </div>

            {node.notes && (
              <p className="mt-2 pt-2 border-t border-zinc-100 dark:border-zinc-800/70 text-[11px] text-zinc-600 dark:text-zinc-400">
                {node.notes}
              </p>
            )}

            {canManage && (
              <div className="flex items-center gap-1.5 mt-3 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => onEdit(node)}
                  className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1 text-[11px] font-medium bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-100 rounded cursor-pointer"
                >
                  <Pencil className="w-3 h-3" /> Edit
                </button>
                <button
                  type="button"
                  onClick={() => onStartConnect(node)}
                  className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1 text-[11px] font-medium bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/60 text-teal-700 dark:text-teal-400 rounded cursor-pointer"
                >
                  <Cable className="w-3 h-3" /> Hubungkan
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(node)}
                  className="p-1 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 rounded cursor-pointer"
                  aria-label="Hapus titik"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </InfoWindow>
      )}
    </>
  );
}

function CustomerMonitorMarker({
  info,
  isSelected,
  canManage,
  canIsolate,
  onSelect,
  onCloseInfo,
  onStartReposition,
  onToggleStatus,
}: {
  info: CustomerMonitorInfo;
  isSelected: boolean;
  canManage: boolean;
  canIsolate: boolean;
  onSelect: (customerId: string) => void;
  onCloseInfo: () => void;
  onStartReposition: (customer: Customer) => void;
  onToggleStatus: (customer: Customer, nextStatus: 'active' | 'isolated') => Promise<void>;
}) {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const { customer, cpe, latestInvoice, health } = info;
  if (!hasCoords(customer)) return null;

  const meta = CUSTOMER_HEALTH_META[health];
  const isCritical = health === 'los' || health === 'isolated';

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: customer.lat, lng: customer.lng }}
        title={`${customer.fullName} — ${meta.label}`}
        onClick={() => onSelect(customer.id)}
        zIndex={isSelected ? 75 : isCritical ? 55 : 35}
      >
        <div className="relative flex flex-col items-center cursor-pointer select-none group">
          <div className="relative">
            <div
              className={`w-7 h-7 rounded-full flex items-center justify-center text-white border-2 shadow-sm transition-transform group-hover:scale-110 ${meta.bg} ${meta.ring}`}
            >
              <User className="w-3.5 h-3.5" />
            </div>
            {meta.badge && (
              <span className="absolute -top-1.5 -right-2 px-1 min-w-[16px] h-4 rounded-full bg-white text-slate-900 border border-slate-300 text-[9px] font-bold flex items-center justify-center leading-none shadow-xs">
                {meta.badge}
              </span>
            )}
          </div>
          <div
            className={`mt-0.5 px-1.5 py-0.5 rounded text-[9px] font-semibold leading-tight max-w-[104px] truncate border ${
              isSelected
                ? 'bg-slate-900 text-white border-slate-900'
                : isCritical
                  ? 'bg-red-50 dark:bg-red-950/50 text-red-900 dark:text-red-200 border-red-300 dark:border-red-800/80'
                  : 'bg-white/95 dark:bg-zinc-900/95 text-zinc-800 dark:text-zinc-100 border-zinc-300 dark:border-zinc-700'
            }`}
          >
            {shortCustomerName(customer.fullName)}
          </div>
        </div>
      </AdvancedMarker>

      {isSelected && marker && (
        <InfoWindow anchor={marker} onCloseClick={onCloseInfo} maxWidth={310}>
          <div className="p-1 text-zinc-800 dark:text-zinc-100 font-sans min-w-[250px]">
            <div className="flex items-start justify-between gap-2 mb-1.5">
              <div className="min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Pelanggan · {customer.serviceType.toUpperCase()}
                </div>
                <div className="text-sm font-bold text-zinc-900 dark:text-zinc-50 leading-snug">
                  {customer.fullName}
                </div>
                <div className="font-mono text-[11px] text-teal-700 dark:text-teal-400">
                  {customer.pppoeUser || customer.phone || '-'}
                </div>
              </div>
              <StatusText tone={meta.tone} label={meta.label} />
            </div>

            {customer.address && (
              <p className="text-[11px] text-zinc-600 dark:text-zinc-400 mb-2 leading-snug">{customer.address}</p>
            )}

            <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] border-t border-zinc-200 dark:border-zinc-800 pt-2">
              <div className="text-zinc-500 dark:text-zinc-400">Paket</div>
              <div className="text-right font-medium text-zinc-900 dark:text-zinc-50 truncate">
                {customer.packageName || '-'}
              </div>
              <div className="text-zinc-500 dark:text-zinc-400">No. WhatsApp</div>
              <div className="font-mono text-right text-zinc-900 dark:text-zinc-50">{customer.phone || '-'}</div>
              <div className="text-zinc-500 dark:text-zinc-400">IP Address</div>
              <div className="font-mono text-right text-zinc-900 dark:text-zinc-50">{customer.ipAddress || '-'}</div>
              <div className="text-zinc-500 dark:text-zinc-400">OLT / Port</div>
              <div className="font-mono text-right text-zinc-900 dark:text-zinc-50 truncate">
                {customer.oltName || '-'} {customer.ponPort ? `(${customer.ponPort})` : ''}
              </div>
              <div className="text-zinc-500 dark:text-zinc-400">SN ONU</div>
              <div className="font-mono text-right text-zinc-900 dark:text-zinc-50">{customer.onuSerial || '-'}</div>
            </div>

            {cpe && (
              <div className="mt-2 p-2 bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-800 rounded-lg text-[11px]">
                <div className="flex items-center justify-between mb-1">
                  <span className="font-semibold text-zinc-700 dark:text-zinc-300">Telemetri GenieACS</span>
                  <StatusText
                    tone={cpe.status === 'online' ? 'success' : 'danger'}
                    label={cpe.status === 'online' ? 'Online' : cpe.status === 'los' ? 'LOS' : 'Offline'}
                  />
                </div>
                <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 font-mono tabular-nums text-[10px]">
                  <span className="text-zinc-500 dark:text-zinc-400 font-sans">Rx / Tx Power</span>
                  <span className="text-right text-zinc-900 dark:text-zinc-50">
                    {formatDbm(cpe.rxPowerDbm)} / {formatDbm(cpe.txPowerDbm)}
                  </span>
                  <span className="text-zinc-500 dark:text-zinc-400 font-sans">Suhu / SSID</span>
                  <span className="text-right text-zinc-900 dark:text-zinc-50 truncate">
                    {cpe.temperatureC}°C · {cpe.ssid || '-'}
                  </span>
                </div>
              </div>
            )}

            {latestInvoice && (
              <div className="mt-2 flex items-center justify-between text-[11px] pt-2 border-t border-zinc-100 dark:border-zinc-800/70">
                <span className="text-zinc-500 dark:text-zinc-400">Tagihan {latestInvoice.period}</span>
                <span
                  className={`font-mono font-semibold tabular-nums ${
                    latestInvoice.status === 'paid'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : latestInvoice.status === 'overdue'
                        ? 'text-red-700 dark:text-red-400'
                        : 'text-amber-700 dark:text-amber-400'
                  }`}
                >
                  {formatRupiah(latestInvoice.amount)} (
                  {latestInvoice.status === 'paid'
                    ? 'Lunas'
                    : latestInvoice.status === 'overdue'
                      ? 'Menunggak'
                      : 'Belum Bayar'}
                  )
                </span>
              </div>
            )}

            <div className="mt-1.5 text-[10px] font-mono tabular-nums text-zinc-400 dark:text-zinc-500">
              {customer.lat.toFixed(6)}, {customer.lng.toFixed(6)}
            </div>

            {(canManage || (canIsolate && customer.status !== 'terminated')) && (
              <div className="flex items-center gap-1.5 mt-2.5 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                {canManage && (
                  <button
                    type="button"
                    onClick={() => onStartReposition(customer)}
                    className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1 text-[11px] font-medium bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/60 text-teal-700 dark:text-teal-400 rounded cursor-pointer"
                  >
                    <LocateFixed className="w-3 h-3" /> Pindahkan
                  </button>
                )}
                {canIsolate && customer.status !== 'terminated' && (
                  <button
                    type="button"
                    onClick={() =>
                      void onToggleStatus(
                        customer,
                        customer.status === 'isolated' ? 'active' : 'isolated',
                      )
                    }
                    className={`flex-1 inline-flex items-center justify-center gap-1 px-2 py-1 text-[11px] font-medium rounded cursor-pointer ${
                      customer.status === 'isolated'
                        ? 'bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/80'
                        : 'bg-red-50 dark:bg-red-950/50 hover:bg-red-100 text-red-800 dark:text-red-300 border border-red-200 dark:border-red-900/70'
                    }`}
                  >
                    {customer.status === 'isolated' ? (
                      <>
                        <CheckCircle className="w-3 h-3" /> Aktifkan
                      </>
                    ) : (
                      <>
                        <Ban className="w-3 h-3" /> Isolir
                      </>
                    )}
                  </button>
                )}
              </div>
            )}
          </div>
        </InfoWindow>
      )}
    </>
  );
}

// --- Main View ---

export function FtthMapView({
  nodes,
  links,
  customers,
  invoices,
  cpes,
  branches,
  selectedBranchId,
  canManage,
  canIsolate,
  initialFocusCustomerId,
  onClearInitialFocusCustomer,
  onSaveNode,
  onDeleteNode,
  onSaveLink,
  onDeleteLink,
  onSaveCustomerLocation,
  onToggleCustomerStatus,
  onSeedSample,
  onSeedCustomerCoords,
}: FtthMapViewProps) {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

  const [mode, setMode] = useState<'select' | 'add_node' | 'connect_link' | 'pin_customer'>('select');
  const [pinCustomerId, setPinCustomerId] = useState<string | null>(null);
  const [mapType, setMapType] = useState<'roadmap' | 'hybrid'>('roadmap');
  const [layerFilter, setLayerFilter] = useState<
    'all' | 'customers_only' | 'customers_alert' | FtthNodeType
  >('all');
  const [showCustomersLayer, setShowCustomersLayer] = useState(true);
  const [visibleLinkTypes, setVisibleLinkTypes] = useState<Record<FtthLinkType, boolean>>({
    feeder: true,
    distribution: true,
    drop: true,
  });

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [selectedLinkId, setSelectedLinkId] = useState<string | null>(null);
  const [connectFromId, setConnectFromId] = useState<string | null>(null);

  const [focusTarget, setFocusTarget] = useState<{ lat: number; lng: number; zoom?: number } | null>(null);
  const [fitTrigger, setFitTrigger] = useState(0);
  const [tableTab, setTableTab] = useState<'customers' | 'nodes' | 'links'>('customers');
  const [customerSearch, setCustomerSearch] = useState('');

  const [nodeModalOpen, setNodeModalOpen] = useState(false);
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null);
  const [nodeForm, setNodeForm] = useState<NodeFormState>({
    branchId: '',
    code: '',
    name: '',
    nodeType: 'odp',
    lat: String(DEFAULT_CENTER.lat),
    lng: String(DEFAULT_CENTER.lng),
    capacityPorts: '8',
    usedPorts: '0',
    splitter: '1:8',
    rxPowerDbm: '-19.5',
    parentCode: '',
    status: 'active',
    notes: '',
  });
  const [nodeError, setNodeError] = useState('');
  const [savingNode, setSavingNode] = useState(false);

  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [editingLinkId, setEditingLinkId] = useState<string | null>(null);
  const [linkForm, setLinkForm] = useState<LinkFormState>({
    branchId: '',
    name: '',
    linkType: 'distribution',
    fromNodeId: '',
    toNodeId: '',
    coreCount: '12',
    lengthMeters: '0',
    status: 'active',
  });
  const [linkError, setLinkError] = useState('');
  const [savingLink, setSavingLink] = useState(false);

  const [seedingSample, setSeedingSample] = useState(false);
  const [seedingCustCoords, setSeedingCustCoords] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<{ type: 'node' | 'link'; id: string; label: string } | null>(null);

  const defaultBranchId =
    selectedBranchId !== 'all' ? selectedBranchId : branches[0]?.id || '';

  const nodeById = useMemo(() => {
    const m = new globalThis.Map<string, FtthNode>();
    nodes.forEach((n) => m.set(n.id, n));
    return m;
  }, [nodes]);

  const branchNameById = useMemo(() => {
    const m = new globalThis.Map<string, string>();
    branches.forEach((b) => m.set(b.id, b.name));
    return m;
  }, [branches]);

  // Build customer monitoring enrichment (GenieACS + Invoice)
  const customerInfos: CustomerMonitorInfo[] = useMemo(() => {
    return customers.map((customer) => {
      const sn = customer.onuSerial.trim().toUpperCase();
      const pppoe = customer.pppoeUser.trim().toLowerCase();
      const cpe =
        cpes.find(
          (g) =>
            (sn && g.serialNumber.trim().toUpperCase() === sn) ||
            (pppoe && g.pppoeUser.trim().toLowerCase() === pppoe),
        ) || null;

      const custInvoices = invoices.filter((inv) => inv.customerId === customer.id);
      const latestInvoice =
        custInvoices.find((i) => i.status === 'overdue') ||
        custInvoices.find((i) => i.status === 'unpaid') ||
        custInvoices[0] ||
        null;

      let health: CustomerHealthKey = 'normal';
      if (cpe && (cpe.status === 'los' || cpe.status === 'offline')) {
        health = 'los';
      } else if (customer.status === 'isolated') {
        health = 'isolated';
      } else if (customer.status === 'pending') {
        health = 'pending';
      } else if (latestInvoice?.status === 'overdue') {
        health = 'overdue';
      } else if (latestInvoice?.status === 'unpaid') {
        health = 'unpaid';
      }

      return { customer, cpe, latestInvoice, health };
    });
  }, [customers, cpes, invoices]);

  const mappedCustomerInfos = useMemo(
    () => customerInfos.filter((ci) => hasCoords(ci.customer)),
    [customerInfos],
  );

  const unmappedCustomers = useMemo(
    () => customers.filter((c) => !hasCoords(c)),
    [customers],
  );

  const visibleCustomerInfos = useMemo(() => {
    if (!showCustomersLayer) return [];
    if (layerFilter === 'customers_alert') {
      return mappedCustomerInfos.filter((ci) =>
        ['los', 'isolated', 'overdue'].includes(ci.health),
      );
    }
    if (layerFilter === 'all' || layerFilter === 'customers_only') {
      return mappedCustomerInfos;
    }
    return [];
  }, [showCustomersLayer, layerFilter, mappedCustomerInfos]);

  const filteredNodes = useMemo(() => {
    if (layerFilter === 'customers_only' || layerFilter === 'customers_alert') return [];
    return layerFilter === 'all' ? nodes : nodes.filter((n) => n.nodeType === layerFilter);
  }, [nodes, layerFilter]);

  const visibleLinks = useMemo(() => {
    if (layerFilter === 'customers_only' || layerFilter === 'customers_alert') return [];
    return links.filter((l) => visibleLinkTypes[l.linkType]);
  }, [links, visibleLinkTypes, layerFilter]);

  const filteredCustomerRows = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    return customerInfos.filter((ci) => {
      if (!q) return true;
      const c = ci.customer;
      return (
        c.fullName.toLowerCase().includes(q) ||
        c.pppoeUser.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.onuSerial.toLowerCase().includes(q)
      );
    });
  }, [customerInfos, customerSearch]);

  const allVisiblePoints = useMemo(() => {
    const pts: { lat: number; lng: number }[] = [];
    filteredNodes.forEach((n) => pts.push({ lat: n.lat, lng: n.lng }));
    visibleCustomerInfos.forEach((ci) => {
      if (hasCoords(ci.customer)) pts.push({ lat: ci.customer.lat, lng: ci.customer.lng });
    });
    return pts;
  }, [filteredNodes, visibleCustomerInfos]);

  const initialCenter = useMemo(() => {
    if (allVisiblePoints.length === 0) return DEFAULT_CENTER;
    const sumLat = allVisiblePoints.reduce((acc, p) => acc + p.lat, 0);
    const sumLng = allVisiblePoints.reduce((acc, p) => acc + p.lng, 0);
    return { lat: sumLat / allVisiblePoints.length, lng: sumLng / allVisiblePoints.length };
  }, [allVisiblePoints]);

  // Handle jump from CustomersView "Locate on map" button
  useEffect(() => {
    if (!initialFocusCustomerId) return;
    const target = customers.find((c) => c.id === initialFocusCustomerId);
    if (target) {
      setShowCustomersLayer(true);
      setTableTab('customers');
      if (hasCoords(target)) {
        setSelectedNodeId(null);
        setSelectedLinkId(null);
        setSelectedCustomerId(target.id);
        setFocusTarget({ lat: target.lat, lng: target.lng, zoom: 17 });
      } else if (canManage) {
        setMode('pin_customer');
        setPinCustomerId(target.id);
      }
    }
    onClearInitialFocusCustomer?.();
  }, [initialFocusCustomerId, customers, canManage, onClearInitialFocusCustomer]);

  const selectedLink = useMemo(
    () => (selectedLinkId ? links.find((l) => l.id === selectedLinkId) || null : null),
    [links, selectedLinkId],
  );

  const pinningCustomer = useMemo(
    () => (pinCustomerId ? customers.find((c) => c.id === pinCustomerId) || null : null),
    [customers, pinCustomerId],
  );

  // KPI metrics
  const kpis = useMemo(() => {
    let olt = 0;
    let odc = 0;
    let odp = 0;
    nodes.forEach((n) => {
      if (n.nodeType === 'olt') olt++;
      else if (n.nodeType === 'odc') odc++;
      else if (n.nodeType === 'odp') odp++;
    });
    const totalLength = links.reduce((sum, l) => sum + (l.lengthMeters || 0), 0);
    const cutLinks = links.filter((l) => l.status === 'cut').length;

    let custNormal = 0;
    let custLos = 0;
    let custIso = 0;
    let custOverdue = 0;
    customerInfos.forEach((ci) => {
      if (ci.health === 'normal') custNormal++;
      else if (ci.health === 'los') custLos++;
      else if (ci.health === 'isolated') custIso++;
      else if (ci.health === 'overdue') custOverdue++;
    });

    return {
      olt,
      odc,
      odp,
      totalLength,
      cutLinks,
      custNormal,
      custLos,
      custIso,
      custOverdue,
    };
  }, [nodes, links, customerInfos]);

  const openAddNodeModal = useCallback(
    (lat?: number, lng?: number) => {
      const nextLat = typeof lat === 'number' ? lat : initialCenter.lat;
      const nextLng = typeof lng === 'number' ? lng : initialCenter.lng;
      const count = nodes.filter((n) => n.nodeType === 'odp').length + 1;
      setEditingNodeId(null);
      setNodeError('');
      setNodeForm({
        branchId: defaultBranchId,
        code: `ODP-${String(count).padStart(2, '0')}`,
        name: `ODP Baru #${count}`,
        nodeType: 'odp',
        lat: nextLat.toFixed(6),
        lng: nextLng.toFixed(6),
        capacityPorts: '8',
        usedPorts: '0',
        splitter: '1:8',
        rxPowerDbm: '-19.5',
        parentCode: nodes.find((n) => n.nodeType === 'odc')?.code || '',
        status: 'active',
        notes: '',
      });
      setNodeModalOpen(true);
      setMode('select');
    },
    [defaultBranchId, initialCenter.lat, initialCenter.lng, nodes],
  );

  const openEditNodeModal = useCallback((node: FtthNode) => {
    setEditingNodeId(node.id);
    setNodeError('');
    setNodeForm({
      branchId: node.branchId,
      code: node.code,
      name: node.name,
      nodeType: node.nodeType,
      lat: node.lat.toFixed(6),
      lng: node.lng.toFixed(6),
      capacityPorts: String(node.capacityPorts),
      usedPorts: String(node.usedPorts),
      splitter: node.splitter,
      rxPowerDbm: String(node.rxPowerDbm),
      parentCode: node.parentCode,
      status: node.status,
      notes: node.notes,
    });
    setSelectedNodeId(null);
    setNodeModalOpen(true);
  }, []);

  const openAddLinkModal = useCallback(
    (fromId?: string, toId?: string) => {
      const fNode = fromId ? nodeById.get(fromId) : nodes[0];
      const tNode = toId ? nodeById.get(toId) : nodes.find((n) => n.id !== fNode?.id);
      const dist =
        fNode && tNode ? calcHaversineMeters(fNode.lat, fNode.lng, tNode.lat, tNode.lng) : 0;
      const inferredType: FtthLinkType =
        fNode?.nodeType === 'olt' || tNode?.nodeType === 'olt'
          ? 'feeder'
          : fNode?.nodeType === 'customer' || tNode?.nodeType === 'customer'
            ? 'drop'
            : 'distribution';

      setEditingLinkId(null);
      setLinkError('');
      setLinkForm({
        branchId: fNode?.branchId || defaultBranchId,
        name: fNode && tNode ? `${fNode.code} ke ${tNode.code}` : 'Jalur Fiber Baru',
        linkType: inferredType,
        fromNodeId: fNode?.id || '',
        toNodeId: tNode?.id || '',
        coreCount: String(LINK_TYPE_META[inferredType].defaultCore),
        lengthMeters: String(dist),
        status: 'active',
      });
      setConnectFromId(null);
      setMode('select');
      setLinkModalOpen(true);
    },
    [defaultBranchId, nodeById, nodes],
  );

  const openEditLinkModal = useCallback((link: FtthLink) => {
    setEditingLinkId(link.id);
    setLinkError('');
    setLinkForm({
      branchId: link.branchId,
      name: link.name,
      linkType: link.linkType,
      fromNodeId: link.fromNodeId,
      toNodeId: link.toNodeId,
      coreCount: String(link.coreCount),
      lengthMeters: String(link.lengthMeters),
      status: link.status,
    });
    setLinkModalOpen(true);
  }, []);

  const handleMarkerSelect = useCallback(
    (node: FtthNode) => {
      if (mode === 'connect_link') {
        if (!connectFromId) {
          setConnectFromId(node.id);
          return;
        }
        if (connectFromId === node.id) {
          setConnectFromId(null);
          return;
        }
        openAddLinkModal(connectFromId, node.id);
        return;
      }
      setSelectedLinkId(null);
      setSelectedCustomerId(null);
      setSelectedNodeId(node.id);
    },
    [mode, connectFromId, openAddLinkModal],
  );

  const handleClearFocus = useCallback(() => setFocusTarget(null), []);

  const handleSaveNodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNodeError('');
    const code = sanitizeCode(nodeForm.code);
    const name = nodeForm.name.trim();
    const lat = Number(nodeForm.lat);
    const lng = Number(nodeForm.lng);
    const capacityPorts = Math.max(0, Math.min(2048, Math.round(Number(nodeForm.capacityPorts) || 0)));
    const usedPorts = Math.max(0, Math.min(2048, Math.round(Number(nodeForm.usedPorts) || 0)));
    const rxPowerDbm = Math.max(-60, Math.min(20, Number(nodeForm.rxPowerDbm) || 0));

    if (!nodeForm.branchId) {
      setNodeError('Pilih kantor cabang terlebih dahulu.');
      return;
    }
    if (code.length < 2) {
      setNodeError('Kode titik minimal 2 karakter (huruf besar, angka, - atau _).');
      return;
    }
    if (name.length < 2) {
      setNodeError('Nama titik minimal 2 karakter.');
      return;
    }
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
      setNodeError('Koordinat latitude/longitude tidak valid.');
      return;
    }

    setSavingNode(true);
    try {
      await onSaveNode(
        {
          branchId: nodeForm.branchId,
          code,
          name: name.slice(0, 100),
          nodeType: nodeForm.nodeType,
          lat,
          lng,
          capacityPorts,
          usedPorts,
          splitter: nodeForm.splitter.trim().slice(0, 24),
          rxPowerDbm,
          parentCode: sanitizeCode(nodeForm.parentCode),
          status: nodeForm.status,
          notes: nodeForm.notes.trim().slice(0, 240),
        },
        editingNodeId || undefined,
      );
      setNodeModalOpen(false);
    } catch {
      setNodeError('Gagal menyimpan titik FTTH. Periksa hak akses dan data.');
    } finally {
      setSavingNode(false);
    }
  };

  const handleSaveLinkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLinkError('');
    const name = linkForm.name.trim();
    const coreCount = Math.max(1, Math.min(576, Math.round(Number(linkForm.coreCount) || 1)));
    const lengthMeters = Math.max(0, Math.min(500000, Math.round(Number(linkForm.lengthMeters) || 0)));

    if (!linkForm.branchId) {
      setLinkError('Pilih kantor cabang.');
      return;
    }
    if (!linkForm.fromNodeId || !linkForm.toNodeId) {
      setLinkError('Pilih titik asal dan tujuan.');
      return;
    }
    if (linkForm.fromNodeId === linkForm.toNodeId) {
      setLinkError('Titik asal dan tujuan tidak boleh sama.');
      return;
    }
    if (name.length < 2) {
      setLinkError('Nama jalur kabel minimal 2 karakter.');
      return;
    }

    setSavingLink(true);
    try {
      await onSaveLink(
        {
          branchId: linkForm.branchId,
          name: name.slice(0, 100),
          linkType: linkForm.linkType,
          fromNodeId: linkForm.fromNodeId,
          toNodeId: linkForm.toNodeId,
          coreCount,
          lengthMeters,
          status: linkForm.status,
        },
        editingLinkId || undefined,
      );
      setLinkModalOpen(false);
    } catch {
      setLinkError('Gagal menyimpan jalur kabel.');
    } finally {
      setSavingLink(false);
    }
  };

  const handleAutoCalcDistance = (fromId: string, toId: string) => {
    const f = nodeById.get(fromId);
    const t = nodeById.get(toId);
    if (!f || !t) return;
    const dist = calcHaversineMeters(f.lat, f.lng, t.lat, t.lng);
    setLinkForm((prev) => ({
      ...prev,
      fromNodeId: fromId,
      toNodeId: toId,
      lengthMeters: String(dist),
      name: `${f.code} ke ${t.code}`,
    }));
  };

  const handleSeedClick = async () => {
    if (!defaultBranchId) return;
    setSeedingSample(true);
    try {
      await onSeedSample(defaultBranchId);
      setFitTrigger((t) => t + 1);
    } finally {
      setSeedingSample(false);
    }
  };

  const handleSeedCustCoordsClick = async () => {
    setSeedingCustCoords(true);
    try {
      await onSeedCustomerCoords();
      setShowCustomersLayer(true);
      setFitTrigger((t) => t + 1);
    } finally {
      setSeedingCustCoords(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    if (confirmDelete.type === 'node') {
      await onDeleteNode(confirmDelete.id);
      if (selectedNodeId === confirmDelete.id) setSelectedNodeId(null);
    } else {
      await onDeleteLink(confirmDelete.id);
      if (selectedLinkId === confirmDelete.id) setSelectedLinkId(null);
    }
    setConfirmDelete(null);
  };

  if (branches.length === 0) {
    return (
      <div className="space-y-6">
        <PageHeading
          title="Peta FTTH & Monitoring Pelanggan"
          description="Pemantauan lokasi pelanggan, telemetri ONU GenieACS, serta jalur kabel OLT/ODC/ODP."
        />
        <EmptyState
          icon={MapPin}
          title="Belum Ada Kantor Cabang"
          description="Buat minimal satu kantor cabang (atau muat data contoh dari menu Ringkasan) sebelum menggunakan peta FTTH dan monitoring pelanggan."
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeading
        title="Peta FTTH & Monitoring Pelanggan"
        description="Pantau posisi dan status koneksi pelanggan (online, LOS, isolir, tunggakan) bersama topologi OLT, ODC, ODP, dan jalur kabel fiber."
        action={
          canManage ? (
            <div className="flex flex-wrap items-center gap-2">
              {unmappedCustomers.length > 0 && (
                <button
                  type="button"
                  onClick={() => void handleSeedCustCoordsClick()}
                  disabled={seedingCustCoords}
                  className={BTN_SECONDARY}
                >
                  <LocateFixed className="w-4 h-4" />
                  {seedingCustCoords
                    ? 'Memetakan...'
                    : `Set Titik Pelanggan (${unmappedCustomers.length})`}
                </button>
              )}
              {nodes.length === 0 && (
                <button
                  type="button"
                  onClick={() => void handleSeedClick()}
                  disabled={seedingSample}
                  className={BTN_SECONDARY}
                >
                  <Database className="w-4 h-4" />
                  {seedingSample ? 'Memuat...' : 'Muat Titik Contoh FTTH'}
                </button>
              )}
              <button
                type="button"
                onClick={() => openAddLinkModal()}
                disabled={nodes.length < 2}
                className={BTN_SECONDARY}
              >
                <Cable className="w-4 h-4" />
                Hubungkan Kabel
              </button>
              <button type="button" onClick={() => openAddNodeModal()} className={BTN_PRIMARY}>
                <Plus className="w-4 h-4" />
                Tambah Titik
              </button>
            </div>
          ) : undefined
        }
      />

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
          <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Pelanggan Terpetakan</div>
          <div className="mt-1.5 font-mono text-xl font-bold tabular-nums text-zinc-900 dark:text-zinc-50">
            {mappedCustomerInfos.length} / {customers.length}
          </div>
          <div className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
            {kpis.custNormal} normal · {kpis.custOverdue} menunggak
          </div>
        </div>
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
          <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">LOS &amp; Terisolir</div>
          <div
            className={`mt-1.5 font-mono text-xl font-bold tabular-nums ${
              kpis.custLos + kpis.custIso > 0 ? 'text-red-700 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {kpis.custLos + kpis.custIso}
          </div>
          <div className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
            {kpis.custLos} LOS/Offline · {kpis.custIso} isolir
          </div>
        </div>
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
          <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Aset FTTH</div>
          <div className="mt-1.5 font-mono text-xl font-bold tabular-nums text-zinc-900 dark:text-zinc-50">
            {nodes.length}
          </div>
          <div className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
            OLT {kpis.olt} · ODC {kpis.odc} · ODP {kpis.odp}
          </div>
        </div>
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
          <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Panjang Kabel Fiber</div>
          <div className="mt-1.5 font-mono text-xl font-bold tabular-nums text-zinc-900 dark:text-zinc-50">
            {formatDistance(kpis.totalLength)}
          </div>
          <div className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
            {links.length} ruas · {kpis.cutLinks} putus
          </div>
        </div>
      </div>

      {/* Toolbar & Map Card */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3">
          {/* Interaction Mode */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setMode('select');
                setConnectFromId(null);
                setPinCustomerId(null);
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
                mode === 'select'
                  ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 border-teal-200 dark:border-teal-800'
                  : 'bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800/60'
              }`}
            >
              <MousePointer2 className="w-3.5 h-3.5" /> Pilih / Geser
            </button>
            {canManage && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setMode('add_node');
                    setConnectFromId(null);
                    setPinCustomerId(null);
                    setSelectedNodeId(null);
                    setSelectedCustomerId(null);
                  }}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
                    mode === 'add_node'
                      ? 'bg-teal-700 dark:bg-teal-600 text-white border-teal-600 dark:border-teal-500'
                      : 'bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800/60'
                  }`}
                >
                  <MapPin className="w-3.5 h-3.5" /> Tambah Titik FTTH
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('connect_link');
                    setConnectFromId(null);
                    setPinCustomerId(null);
                    setSelectedNodeId(null);
                    setSelectedCustomerId(null);
                  }}
                  disabled={nodes.length < 2}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border cursor-pointer disabled:opacity-40 ${
                    mode === 'connect_link'
                      ? 'bg-teal-700 dark:bg-teal-600 text-white border-teal-600 dark:border-teal-500'
                      : 'bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800/60'
                  }`}
                >
                  <Cable className="w-3.5 h-3.5" /> Tarik Kabel
                </button>
              </>
            )}
          </div>

          {/* Filters & Layers */}
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter lapisan peta"
              value={layerFilter}
              onChange={(e) => setLayerFilter(e.target.value as typeof layerFilter)}
              className="px-2.5 py-1.5 text-xs bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-700 dark:text-zinc-300"
            >
              <option value="all">Semua Lapisan</option>
              <option value="customers_only">Hanya Pelanggan ({mappedCustomerInfos.length})</option>
              <option value="customers_alert">Pelanggan Bermasalah (LOS/Isolir/Tunggak)</option>
              <option value="olt">Hanya OLT</option>
              <option value="odc">Hanya ODC</option>
              <option value="odp">Hanya ODP</option>
              <option value="closure">Hanya Closure / Tiang</option>
            </select>

            <button
              type="button"
              onClick={() => setMapType((m) => (m === 'roadmap' ? 'hybrid' : 'roadmap'))}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800/60 cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5" />
              {mapType === 'roadmap' ? 'Satelit' : 'Peta Jalan'}
            </button>

            <button
              type="button"
              onClick={() => setFitTrigger((t) => t + 1)}
              disabled={allVisiblePoints.length === 0}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800/60 disabled:opacity-40 cursor-pointer"
              title="Sesuaikan tampilan ke semua titik"
            >
              <Maximize2 className="w-3.5 h-3.5" /> Semua
            </button>
          </div>
        </div>

        {/* Interactive Mode Hint Bar */}
        {mode !== 'select' && (
          <div className="px-4 py-2 bg-teal-50 dark:bg-teal-950/60 border-b border-teal-200 dark:border-teal-800 flex items-center justify-between gap-2 text-xs text-teal-700 dark:text-teal-400">
            <span className="font-medium">
              {mode === 'add_node'
                ? 'Klik lokasi mana saja pada peta untuk menempatkan titik FTTH baru.'
                : mode === 'pin_customer'
                  ? `Klik lokasi rumah atau gedung milik ${pinningCustomer?.fullName || 'pelanggan'} pada peta untuk menyimpan koordinat.`
                  : connectFromId
                    ? `Titik awal dipilih (${nodeById.get(connectFromId)?.code}). Sekarang klik titik tujuan.`
                    : 'Klik titik asal pada peta, lalu klik titik tujuan untuk menarik jalur kabel fiber.'}
            </span>
            <button
              type="button"
              onClick={() => {
                setMode('select');
                setConnectFromId(null);
                setPinCustomerId(null);
              }}
              className="font-semibold underline cursor-pointer shrink-0"
            >
              Batal
            </button>
          </div>
        )}

        {/* Map Container */}
        <div className="relative h-[560px] w-full bg-zinc-100 dark:bg-zinc-800">
          {!apiKey ? (
            <div className="h-full w-full flex flex-col items-center justify-center p-6 text-center">
              <AlertTriangle className="w-8 h-8 text-amber-600 dark:text-amber-400 mb-2" />
              <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">
                Kunci API Google Maps Belum Tersedia
              </h3>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1 max-w-md">
                Tambahkan variabel lingkungan <span className="font-mono">VITE_GOOGLE_MAPS_API_KEY</span> untuk mengaktifkan peta interaktif. Data pelanggan, titik, dan kabel tetap dapat dikelola pada tabel di bawah.
              </p>
            </div>
          ) : (
            <APIProvider apiKey={apiKey} libraries={['marker']} language="id" region="ID">
              <GoogleMap
                mapId="DEMO_MAP_ID"
                internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                defaultCenter={initialCenter}
                defaultZoom={allVisiblePoints.length > 0 ? 14 : 13}
                mapTypeId={mapType}
                gestureHandling="greedy"
                disableDefaultUI={false}
                streetViewControl={false}
                mapTypeControl={false}
                fullscreenControl={true}
                onClick={(ev) => {
                  if (mode === 'add_node' && ev.detail.latLng) {
                    openAddNodeModal(ev.detail.latLng.lat, ev.detail.latLng.lng);
                    return;
                  }
                  if (mode === 'pin_customer' && pinCustomerId && ev.detail.latLng) {
                    const targetId = pinCustomerId;
                    const { lat, lng } = ev.detail.latLng;
                    setMode('select');
                    setPinCustomerId(null);
                    void onSaveCustomerLocation(
                      targetId,
                      Number(lat.toFixed(6)),
                      Number(lng.toFixed(6)),
                    ).then(() => {
                      setShowCustomersLayer(true);
                      setSelectedCustomerId(targetId);
                      setFocusTarget({ lat, lng, zoom: 17 });
                    });
                    return;
                  }
                  setSelectedNodeId(null);
                  setSelectedCustomerId(null);
                  setSelectedLinkId(null);
                }}
                style={{ width: '100%', height: '100%' }}
              >
                <MapViewportController
                  focusTarget={focusTarget}
                  fitTrigger={fitTrigger}
                  points={allVisiblePoints}
                  onClearFocus={handleClearFocus}
                />

                <FiberLinksLayer
                  links={visibleLinks}
                  nodeById={nodeById}
                  selectedLinkId={selectedLinkId}
                  onSelectLink={(id) => {
                    setSelectedNodeId(null);
                    setSelectedCustomerId(null);
                    setSelectedLinkId(id);
                  }}
                />

                {filteredNodes.map((node) => (
                  <FtthMarkerItem
                    key={node.id}
                    node={node}
                    isSelected={selectedNodeId === node.id}
                    isConnectSource={connectFromId === node.id}
                    canManage={canManage}
                    onSelect={handleMarkerSelect}
                    onCloseInfo={() => setSelectedNodeId(null)}
                    onEdit={openEditNodeModal}
                    onDelete={(n) =>
                      setConfirmDelete({ type: 'node', id: n.id, label: `${n.code} (${n.name})` })
                    }
                    onStartConnect={(n) => {
                      setSelectedNodeId(null);
                      setSelectedCustomerId(null);
                      setMode('connect_link');
                      setConnectFromId(n.id);
                    }}
                  />
                ))}

                {visibleCustomerInfos.map((ci) => (
                  <CustomerMonitorMarker
                    key={`cust-${ci.customer.id}`}
                    info={ci}
                    isSelected={selectedCustomerId === ci.customer.id}
                    canManage={canManage}
                    canIsolate={canIsolate}
                    onSelect={(custId) => {
                      setSelectedNodeId(null);
                      setSelectedLinkId(null);
                      setSelectedCustomerId(custId);
                    }}
                    onCloseInfo={() => setSelectedCustomerId(null)}
                    onStartReposition={(c) => {
                      setSelectedCustomerId(null);
                      setMode('pin_customer');
                      setPinCustomerId(c.id);
                    }}
                    onToggleStatus={onToggleCustomerStatus}
                  />
                ))}
              </GoogleMap>
            </APIProvider>
          )}

          {/* Selected Link Floating Card */}
          {selectedLink && (
            <div className="absolute bottom-4 left-4 right-4 sm:right-auto sm:w-80 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-md p-3.5 z-20">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Kabel {LINK_TYPE_META[selectedLink.linkType].label}
                  </div>
                  <div className="text-sm font-bold text-zinc-900 dark:text-zinc-50">{selectedLink.name}</div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedLinkId(null)}
                  className="p-1 text-zinc-400 dark:text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-200 rounded cursor-pointer"
                  aria-label="Tutup detail kabel"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-1 text-xs">
                <span className="text-zinc-500 dark:text-zinc-400">Rute</span>
                <span className="font-mono text-right text-zinc-900 dark:text-zinc-50 truncate">
                  {nodeById.get(selectedLink.fromNodeId)?.code || '?'} →{' '}
                  {nodeById.get(selectedLink.toNodeId)?.code || '?'}
                </span>
                <span className="text-zinc-500 dark:text-zinc-400">Kapasitas</span>
                <span className="font-mono tabular-nums text-right text-zinc-900 dark:text-zinc-50">
                  {selectedLink.coreCount} Core
                </span>
                <span className="text-zinc-500 dark:text-zinc-400">Panjang</span>
                <span className="font-mono tabular-nums text-right text-zinc-900 dark:text-zinc-50">
                  {formatDistance(selectedLink.lengthMeters)}
                </span>
                <span className="text-zinc-500 dark:text-zinc-400">Status</span>
                <div className="flex justify-end">
                  <StatusText
                    tone={LINK_STATUS_META[selectedLink.status].tone}
                    label={LINK_STATUS_META[selectedLink.status].label}
                  />
                </div>
              </div>
              {canManage && (
                <div className="mt-3 pt-2.5 border-t border-zinc-200 dark:border-zinc-800 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEditLinkModal(selectedLink)}
                    className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-100 rounded-lg cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmDelete({ type: 'link', id: selectedLink.id, label: selectedLink.name })
                    }
                    className={BTN_DANGER}
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Hapus
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Layer Legend & Toggle Bar */}
        <div className="px-4 py-2.5 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/60 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none font-medium text-zinc-800 dark:text-zinc-100">
              <input
                type="checkbox"
                checked={showCustomersLayer}
                onChange={(e) => setShowCustomersLayer(e.target.checked)}
                className="rounded border-zinc-300 dark:border-zinc-700"
              />
              <span className="inline-block w-2.5 h-2.5 rounded-full bg-emerald-600" />
              <span>Pelanggan ({mappedCustomerInfos.length})</span>
            </label>
            <span className="text-zinc-300 dark:text-zinc-600">|</span>
            {(['feeder', 'distribution', 'drop'] as FtthLinkType[]).map((lt) => (
              <label
                key={lt}
                className="inline-flex items-center gap-1.5 cursor-pointer select-none text-zinc-700 dark:text-zinc-300"
              >
                <input
                  type="checkbox"
                  checked={visibleLinkTypes[lt]}
                  onChange={(e) =>
                    setVisibleLinkTypes((prev) => ({ ...prev, [lt]: e.target.checked }))
                  }
                  className="rounded border-zinc-300 dark:border-zinc-700"
                />
                <span
                  className="inline-block w-4 h-1 rounded-full"
                  style={{ backgroundColor: LINK_TYPE_META[lt].color }}
                />
                <span>{LINK_TYPE_META[lt].label}</span>
              </label>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-zinc-600 dark:text-zinc-400">
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-red-600" /> LOS / Offline
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-rose-700" /> Isolir
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-amber-600" /> Tunggakan
            </span>
          </div>
        </div>
      </div>

      {/* Monitoring & Asset Table */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
        <div className="px-4 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-5 overflow-x-auto">
            <button
              type="button"
              onClick={() => setTableTab('customers')}
              className={`py-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                tableTab === 'customers'
                  ? 'border-teal-600 dark:border-teal-500 text-teal-700 dark:text-teal-400'
                  : 'border-transparent text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              Lokasi Pelanggan ({customers.length})
            </button>
            <button
              type="button"
              onClick={() => setTableTab('nodes')}
              className={`py-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                tableTab === 'nodes'
                  ? 'border-teal-600 dark:border-teal-500 text-teal-700 dark:text-teal-400'
                  : 'border-transparent text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              Titik FTTH ({filteredNodes.length})
            </button>
            <button
              type="button"
              onClick={() => setTableTab('links')}
              className={`py-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                tableTab === 'links'
                  ? 'border-teal-600 dark:border-teal-500 text-teal-700 dark:text-teal-400'
                  : 'border-transparent text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              Jalur Kabel ({links.length})
            </button>
          </div>

          {tableTab === 'customers' && (
            <div className="relative py-2 w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-zinc-400 dark:text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={customerSearch}
                onChange={(e) => setCustomerSearch(e.target.value)}
                placeholder="Cari pelanggan / PPPoE..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/25 dark:focus:ring-teal-400/25"
              />
            </div>
          )}
        </div>

        <div className="overflow-x-auto">
          {tableTab === 'customers' ? (
            filteredCustomerRows.length === 0 ? (
              <div className="p-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
                Belum ada pelanggan untuk dipantau.
              </div>
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="bg-zinc-50 dark:bg-zinc-800/60 text-xs font-medium text-zinc-500 dark:text-zinc-400 border-b border-zinc-200 dark:border-zinc-800">
                  <tr>
                    <th className="px-4 py-3">Pelanggan</th>
                    <th className="px-4 py-3">PPPoE / ONU</th>
                    <th className="px-4 py-3">Status Monitoring</th>
                    <th className="px-4 py-3 text-right">Rx (GenieACS)</th>
                    <th className="px-4 py-3">Tagihan</th>
                    <th className="px-4 py-3">Koordinat</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                  {filteredCustomerRows.map(({ customer: c, cpe, latestInvoice, health }) => {
                    const hMeta = CUSTOMER_HEALTH_META[health];
                    const mapped = hasCoords(c);
                    return (
                      <tr key={c.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/60">
                        <td className="px-4 py-2.5">
                          <div className="font-medium text-zinc-900 dark:text-zinc-50">{c.fullName}</div>
                          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate max-w-[200px]">
                            {branchNameById.get(c.branchId) || '-'} · {c.address || '-'}
                          </div>
                        </td>
                        <td className="px-4 py-2.5 font-mono text-xs text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                          <div>{c.pppoeUser || '-'}</div>
                          <div className="text-[10px] text-zinc-500 dark:text-zinc-400">{c.onuSerial || '-'}</div>
                        </td>
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          <StatusText tone={hMeta.tone} label={hMeta.label} />
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums text-zinc-800 dark:text-zinc-100 whitespace-nowrap">
                          {cpe ? formatDbm(cpe.rxPowerDbm) : '-'}
                        </td>
                        <td className="px-4 py-2.5 text-xs whitespace-nowrap">
                          {latestInvoice ? (
                            <span
                              className={
                                latestInvoice.status === 'paid'
                                  ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                                  : latestInvoice.status === 'overdue'
                                    ? 'text-red-700 dark:text-red-400 font-medium'
                                    : 'text-amber-700 dark:text-amber-400 font-medium'
                              }
                            >
                              {latestInvoice.status === 'paid'
                                ? 'Lunas'
                                : latestInvoice.status === 'overdue'
                                  ? 'Menunggak'
                                  : 'Belum Bayar'}
                            </span>
                          ) : (
                            <span className="text-zinc-400 dark:text-zinc-500">-</span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-[11px] tabular-nums whitespace-nowrap">
                          {mapped ? (
                            <span className="text-zinc-700 dark:text-zinc-300">
                              {c.lat.toFixed(5)}, {c.lng.toFixed(5)}
                            </span>
                          ) : (
                            <span className="text-amber-700 dark:text-amber-400">Belum diset</span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {mapped && (
                              <button
                                type="button"
                                onClick={() => {
                                  setShowCustomersLayer(true);
                                  setSelectedNodeId(null);
                                  setSelectedLinkId(null);
                                  setSelectedCustomerId(c.id);
                                  setFocusTarget({ lat: c.lat, lng: c.lng, zoom: 18 });
                                }}
                                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/60 rounded cursor-pointer"
                                title="Fokus lokasi pelanggan di peta"
                              >
                                <Crosshair className="w-3.5 h-3.5" /> Pantau
                              </button>
                            )}
                            {canManage && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedCustomerId(null);
                                  setMode('pin_customer');
                                  setPinCustomerId(c.id);
                                }}
                                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded border border-zinc-200 dark:border-zinc-800 cursor-pointer"
                              >
                                <LocateFixed className="w-3.5 h-3.5" />
                                {mapped ? 'Pindah' : 'Pin Peta'}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )
          ) : tableTab === 'nodes' ? (
            filteredNodes.length === 0 ? (
              <div className="p-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
                Belum ada titik FTTH pada filter ini.
              </div>
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="bg-zinc-50 dark:bg-zinc-800/60 text-xs font-medium text-zinc-500 dark:text-zinc-400 border-b border-zinc-200 dark:border-zinc-800">
                  <tr>
                    <th className="px-4 py-3">Kode</th>
                    <th className="px-4 py-3">Nama Titik</th>
                    <th className="px-4 py-3">Tipe</th>
                    <th className="px-4 py-3">Cabang</th>
                    <th className="px-4 py-3 text-right">Port</th>
                    <th className="px-4 py-3 text-right">Rx (dBm)</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                  {filteredNodes.map((n) => (
                    <tr key={n.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/60">
                      <td className="px-4 py-2.5 font-mono text-xs font-semibold text-teal-700 dark:text-teal-400 whitespace-nowrap">
                        {n.code}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-zinc-900 dark:text-zinc-50">{n.name}</div>
                        <div className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                          {n.lat.toFixed(5)}, {n.lng.toFixed(5)}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-xs text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                        {NODE_TYPE_META[n.nodeType].label}
                        {n.splitter && n.splitter !== 'N/A' ? ` (${n.splitter})` : ''}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                        {branchNameById.get(n.branchId) || '-'}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums text-zinc-800 dark:text-zinc-100">
                        {n.usedPorts}/{n.capacityPorts}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums text-zinc-800 dark:text-zinc-100">
                        {formatDbm(n.rxPowerDbm)}
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <StatusText
                          tone={NODE_STATUS_META[n.status].tone}
                          label={NODE_STATUS_META[n.status].label}
                        />
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setFocusTarget({ lat: n.lat, lng: n.lng, zoom: 18 });
                              setSelectedNodeId(n.id);
                              setSelectedCustomerId(null);
                              setSelectedLinkId(null);
                            }}
                            className="p-1.5 text-zinc-600 dark:text-zinc-400 hover:text-teal-700 dark:hover:text-teal-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded cursor-pointer"
                            title="Fokus pada peta"
                          >
                            <Crosshair className="w-3.5 h-3.5" />
                          </button>
                          {canManage && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditNodeModal(n)}
                                className="p-1.5 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded cursor-pointer"
                                title="Edit titik"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmDelete({
                                    type: 'node',
                                    id: n.id,
                                    label: `${n.code} (${n.name})`,
                                  })
                                }
                                className="p-1.5 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 rounded cursor-pointer"
                                title="Hapus titik"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )
          ) : links.length === 0 ? (
            <div className="p-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
              Belum ada jalur kabel fiber yang terhubung.
            </div>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="bg-zinc-50 dark:bg-zinc-800/60 text-xs font-medium text-zinc-500 dark:text-zinc-400 border-b border-zinc-200 dark:border-zinc-800">
                <tr>
                  <th className="px-4 py-3">Nama Jalur</th>
                  <th className="px-4 py-3">Jenis</th>
                  <th className="px-4 py-3">Asal → Tujuan</th>
                  <th className="px-4 py-3 text-right">Core</th>
                  <th className="px-4 py-3 text-right">Panjang</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                {links.map((l) => {
                  const from = nodeById.get(l.fromNodeId);
                  const to = nodeById.get(l.toNodeId);
                  return (
                    <tr key={l.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/60">
                      <td className="px-4 py-2.5 font-medium text-zinc-900 dark:text-zinc-50">{l.name}</td>
                      <td className="px-4 py-2.5 text-xs text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                        {LINK_TYPE_META[l.linkType].label}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-xs text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                        {from?.code || '?'} → {to?.code || '?'}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums text-zinc-800 dark:text-zinc-100">
                        {l.coreCount}C
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums text-zinc-800 dark:text-zinc-100">
                        {formatDistance(l.lengthMeters)}
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <StatusText
                          tone={LINK_STATUS_META[l.status].tone}
                          label={LINK_STATUS_META[l.status].label}
                        />
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {from && to && (
                            <button
                              type="button"
                              onClick={() => {
                                setFocusTarget({
                                  lat: (from.lat + to.lat) / 2,
                                  lng: (from.lng + to.lng) / 2,
                                  zoom: 17,
                                });
                                setSelectedLinkId(l.id);
                                setSelectedNodeId(null);
                                setSelectedCustomerId(null);
                              }}
                              className="p-1.5 text-zinc-600 dark:text-zinc-400 hover:text-teal-700 dark:hover:text-teal-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded cursor-pointer"
                              title="Fokus pada jalur"
                            >
                              <Crosshair className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {canManage && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditLinkModal(l)}
                                className="p-1.5 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded cursor-pointer"
                                title="Edit jalur"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmDelete({ type: 'link', id: l.id, label: l.name })
                                }
                                className="p-1.5 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 rounded cursor-pointer"
                                title="Hapus jalur"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Add / Edit Node Modal */}
      <Modal
        open={nodeModalOpen}
        title={editingNodeId ? 'Edit Titik FTTH' : 'Tambah Titik FTTH'}
        onClose={() => setNodeModalOpen(false)}
      >
        <form onSubmit={(e) => void handleSaveNodeSubmit(e)} className="space-y-4">
          {nodeError && (
            <div className="p-3 text-xs text-red-800 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/70 rounded-lg">
              {nodeError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={LABEL_CLASS}>Kantor Cabang</label>
              <select
                value={nodeForm.branchId}
                disabled={Boolean(editingNodeId)}
                onChange={(e) => setNodeForm((p) => ({ ...p, branchId: e.target.value }))}
                className={INPUT_CLASS}
                required
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} — {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={LABEL_CLASS}>Tipe Perangkat</label>
              <select
                value={nodeForm.nodeType}
                onChange={(e) => {
                  const nt = e.target.value as FtthNodeType;
                  setNodeForm((p) => ({
                    ...p,
                    nodeType: nt,
                    capacityPorts: String(NODE_TYPE_META[nt].defaultCap),
                    splitter: NODE_TYPE_META[nt].defaultSplitter,
                  }));
                }}
                className={INPUT_CLASS}
              >
                <option value="olt">OLT (Central)</option>
                <option value="odc">ODC (Kabinet Distribusi)</option>
                <option value="odp">ODP (Tiang/Wall)</option>
                <option value="closure">Joint Closure / Tiang</option>
                <option value="customer">Titik ONT (Manual)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={LABEL_CLASS}>Kode Titik (Unik)</label>
              <input
                type="text"
                value={nodeForm.code}
                onChange={(e) => setNodeForm((p) => ({ ...p, code: sanitizeCode(e.target.value) }))}
                placeholder="ODP-JKT-01"
                className={`${INPUT_CLASS} font-mono`}
                required
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>Nama Titik</label>
              <input
                type="text"
                value={nodeForm.name}
                onChange={(e) => setNodeForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="ODP Jl. Merdeka Barat"
                className={INPUT_CLASS}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={LABEL_CLASS}>Latitude</label>
              <input
                type="number"
                step="any"
                value={nodeForm.lat}
                onChange={(e) => setNodeForm((p) => ({ ...p, lat: e.target.value }))}
                className={`${INPUT_CLASS} font-mono tabular-nums`}
                required
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>Longitude</label>
              <input
                type="number"
                step="any"
                value={nodeForm.lng}
                onChange={(e) => setNodeForm((p) => ({ ...p, lng: e.target.value }))}
                className={`${INPUT_CLASS} font-mono tabular-nums`}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className={LABEL_CLASS}>Kapasitas Port</label>
              <input
                type="number"
                min={0}
                max={2048}
                value={nodeForm.capacityPorts}
                onChange={(e) => setNodeForm((p) => ({ ...p, capacityPorts: e.target.value }))}
                className={`${INPUT_CLASS} font-mono tabular-nums`}
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>Terpakai</label>
              <input
                type="number"
                min={0}
                max={2048}
                value={nodeForm.usedPorts}
                onChange={(e) => setNodeForm((p) => ({ ...p, usedPorts: e.target.value }))}
                className={`${INPUT_CLASS} font-mono tabular-nums`}
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>Splitter</label>
              <select
                value={nodeForm.splitter}
                onChange={(e) => setNodeForm((p) => ({ ...p, splitter: e.target.value }))}
                className={INPUT_CLASS}
              >
                <option value="N/A">N/A</option>
                <option value="1:2">1:2</option>
                <option value="1:4">1:4</option>
                <option value="1:8">1:8</option>
                <option value="1:16">1:16</option>
                <option value="1:32">1:32</option>
              </select>
            </div>
            <div>
              <label className={LABEL_CLASS}>Rx Optik (dBm)</label>
              <input
                type="number"
                step="0.1"
                min={-60}
                max={20}
                value={nodeForm.rxPowerDbm}
                onChange={(e) => setNodeForm((p) => ({ ...p, rxPowerDbm: e.target.value }))}
                className={`${INPUT_CLASS} font-mono tabular-nums`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={LABEL_CLASS}>Kode Induk / Uplink</label>
              <input
                type="text"
                value={nodeForm.parentCode}
                onChange={(e) => setNodeForm((p) => ({ ...p, parentCode: sanitizeCode(e.target.value) }))}
                placeholder="ODC-JKT-01"
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>Status</label>
              <select
                value={nodeForm.status}
                onChange={(e) => setNodeForm((p) => ({ ...p, status: e.target.value as FtthNodeStatus }))}
                className={INPUT_CLASS}
              >
                <option value="active">Aktif</option>
                <option value="full">Penuh</option>
                <option value="maintenance">Perawatan</option>
                <option value="los">LOS / Gangguan</option>
              </select>
            </div>
          </div>

          <div>
            <label className={LABEL_CLASS}>Catatan Lapangan</label>
            <textarea
              rows={2}
              maxLength={240}
              value={nodeForm.notes}
              onChange={(e) => setNodeForm((p) => ({ ...p, notes: e.target.value }))}
              placeholder="Contoh: Tiang PLN sisi utara dekat pos keamanan."
              className={INPUT_CLASS}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setNodeModalOpen(false)} className={BTN_SECONDARY}>
              Batal
            </button>
            <button type="submit" disabled={savingNode} className={BTN_PRIMARY}>
              {savingNode ? 'Menyimpan...' : 'Simpan Titik'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Add / Edit Fiber Link Modal */}
      <Modal
        open={linkModalOpen}
        title={editingLinkId ? 'Edit Jalur Kabel Fiber' : 'Hubungkan Jalur Kabel Fiber'}
        onClose={() => setLinkModalOpen(false)}
      >
        <form onSubmit={(e) => void handleSaveLinkSubmit(e)} className="space-y-4">
          {linkError && (
            <div className="p-3 text-xs text-red-800 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/70 rounded-lg">
              {linkError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={LABEL_CLASS}>Titik Asal</label>
              <select
                value={linkForm.fromNodeId}
                onChange={(e) => handleAutoCalcDistance(e.target.value, linkForm.toNodeId)}
                className={INPUT_CLASS}
                required
              >
                <option value="">-- Pilih Titik Asal --</option>
                {nodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.code} — {n.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={LABEL_CLASS}>Titik Tujuan</label>
              <select
                value={linkForm.toNodeId}
                onChange={(e) => handleAutoCalcDistance(linkForm.fromNodeId, e.target.value)}
                className={INPUT_CLASS}
                required
              >
                <option value="">-- Pilih Titik Tujuan --</option>
                {nodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.code} — {n.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={LABEL_CLASS}>Kantor Cabang</label>
              <select
                value={linkForm.branchId}
                disabled={Boolean(editingLinkId)}
                onChange={(e) => setLinkForm((p) => ({ ...p, branchId: e.target.value }))}
                className={INPUT_CLASS}
                required
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} — {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={LABEL_CLASS}>Nama Jalur</label>
              <input
                type="text"
                value={linkForm.name}
                onChange={(e) => setLinkForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="Feeder OLT-01 ke ODC-01"
                className={INPUT_CLASS}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className={LABEL_CLASS}>Jenis Kabel</label>
              <select
                value={linkForm.linkType}
                onChange={(e) => {
                  const lt = e.target.value as FtthLinkType;
                  setLinkForm((p) => ({
                    ...p,
                    linkType: lt,
                    coreCount: String(LINK_TYPE_META[lt].defaultCore),
                  }));
                }}
                className={INPUT_CLASS}
              >
                <option value="feeder">Feeder</option>
                <option value="distribution">Distribusi</option>
                <option value="drop">Drop Core</option>
              </select>
            </div>
            <div>
              <label className={LABEL_CLASS}>Jumlah Core</label>
              <input
                type="number"
                min={1}
                max={576}
                value={linkForm.coreCount}
                onChange={(e) => setLinkForm((p) => ({ ...p, coreCount: e.target.value }))}
                className={`${INPUT_CLASS} font-mono tabular-nums`}
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>Panjang (m)</label>
              <input
                type="number"
                min={0}
                max={500000}
                value={linkForm.lengthMeters}
                onChange={(e) => setLinkForm((p) => ({ ...p, lengthMeters: e.target.value }))}
                className={`${INPUT_CLASS} font-mono tabular-nums`}
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>Status</label>
              <select
                value={linkForm.status}
                onChange={(e) => setLinkForm((p) => ({ ...p, status: e.target.value as FtthLinkStatus }))}
                className={INPUT_CLASS}
              >
                <option value="active">Normal</option>
                <option value="planned">Rencana</option>
                <option value="cut">Putus (Cut)</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setLinkModalOpen(false)} className={BTN_SECONDARY}>
              Batal
            </button>
            <button type="submit" disabled={savingLink} className={BTN_PRIMARY}>
              {savingLink ? 'Menyimpan...' : 'Simpan Jalur'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(confirmDelete)}
        title="Konfirmasi Hapus"
        onClose={() => setConfirmDelete(null)}
        maxWidth="max-w-md"
      >
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Hapus {confirmDelete?.type === 'node' ? 'titik FTTH' : 'jalur kabel'}{' '}
          <span className="font-semibold text-zinc-900 dark:text-zinc-50">{confirmDelete?.label}</span>?
          {confirmDelete?.type === 'node' &&
            ' Pastikan tidak ada jalur kabel yang masih mengarah ke titik ini.'}
        </p>
        <div className="flex justify-end gap-2 mt-5">
          <button type="button" onClick={() => setConfirmDelete(null)} className={BTN_SECONDARY}>
            Batal
          </button>
          <button type="button" onClick={() => void handleConfirmDelete()} className={BTN_DANGER}>
            Hapus Permanen
          </button>
        </div>
      </Modal>
    </div>
  );
}
