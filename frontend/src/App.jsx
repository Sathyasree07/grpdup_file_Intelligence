const API = `${import.meta.env.VITE_API_URL}/api`;
import logo from '../images/logo.jpg';
import React, { useMemo, useState } from 'react';
import {
  Activity, ArrowDownToLine, Check, ExternalLink, FileImage, Files,
  FolderOpen, HardDrive, Image as ImageIcon, LoaderCircle,
  ScanSearch, ShieldCheck, Trash2, TriangleAlert
} from 'lucide-react';

import {
  Bar, BarChart, CartesianGrid, Cell, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis
} from 'recharts';


<img src={logo} alt="GrpDup Logo" />
async function call(url, options = {}) {
  const response = await fetch(API + url, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    },
    ...options
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.detail || `Request failed (${response.status})`);
  }

  return data;
}

const size = (n = 0) => {
  if (!n) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = n;
  let index = 0;

  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index++;
  }

  return `${value.toFixed(index ? 2 : 0)} ${units[index]}`;
};

const chartText = {
  fill: '#f1f5ff',
  fontSize: 12,
  fontWeight: 600
};

const tooltipStyle = {
  backgroundColor: '#101a2d',
  border: '1px solid #68e0cf',
  borderRadius: '10px',
  color: '#ffffff'
};

export default function App() {
  const [path, setPath] = useState('');
  const [scan, setScan] = useState(null);
  const [result, setResult] = useState(null);
  const [baseline, setBaseline] = useState(null);
  const [threshold, setThreshold] = useState(0.82);

  const [inventoryPage, setInventoryPage] = useState(1);
  const INVENTORY_PAGE_SIZE = 10;
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [filter, setFilter] = useState('');
  const [formatFilter, setFormatFilter] = useState('All');
  const [activeTab, setActiveTab] = useState('all');
  const [deleting, setDeleting] = useState('');

  const records = scan?.records || [];

  const formats = useMemo(
    () => Object.keys(scan?.summary?.formats || {}).sort(),
    [scan]
  );

  const filtered = useMemo(() => records.filter(record => {
    const format = (record.format || 'unknown').toUpperCase();

    return (
      (formatFilter === 'All' || format === formatFilter) &&
      `${record.name || ''} ${record.path || ''}`
        .toLowerCase()
        .includes(filter.toLowerCase())
    );
  }), [records, formatFilter, filter]);

  const totalInventoryPages = Math.ceil(
  filtered.length / INVENTORY_PAGE_SIZE
);

const startIndex = (inventoryPage - 1) * INVENTORY_PAGE_SIZE;

const paginatedRecords = filtered.slice(
  startIndex,
  startIndex + INVENTORY_PAGE_SIZE
);

  const pairCounts = useMemo(() => {
    const pairs = result?.pairs || [];

    return {
      exact: pairs.filter(p => p.relation === 'exact').length,
      near: pairs.filter(p => p.relation === 'near').length,
      contains: pairs.filter(p => p.relation === 'contains').length,
      filename: pairs.filter(p => p.relation === 'filename_only').length
    };
  }, [result]);

  const formatData = useMemo(() => {
    return Object.entries(scan?.summary?.formats || {})
      .map(([name, value]) => ({
        name,
        count: value.count,
        bytes: value.size_bytes
      }))
      .sort((a, b) => b.bytes - a.bytes)
      .slice(0, 9);
  }, [scan]);

  function goToSection(id) {
    const section = document.getElementById(id);
    if (section) {
      section.scrollIntoView({
        behavior: 'smooth',
        block: 'start'
      });
    }
  }

  function viewFile(record) {
    if (!path || !record?.path) {
      setError('File path is unavailable. Please scan the folder again.');
      return;
    }

    const params = new URLSearchParams({
      folder_path: path,
      file_path: record.path
    });

    
    const url = `${API}/file?${params.toString()}`;
    const newTab = window.open(url, '_blank');

    if (!newTab) {
      setError('Your browser blocked the new tab. Allow pop-ups for this local application and try again.');
    }
  }

  async function browse() {
    setError('');

    try {
      const data = await call('/browse');
      if (data.folder_path) setPath(data.folder_path);
    } catch (e) {
      setError(e.message);
    }
  }

  async function doScan() {
    if (!path.trim()) {
      setError('Choose or enter a folder path first.');
      return;
    }

    setBusy('scan');
    setError('');
    setNotice('');
    setResult(null);
    setBaseline(null);

    try {
      const data = await call('/scan', {
        method: 'POST',
        body: JSON.stringify({ folder_path: path })
      });

      setScan(data);
      setInventoryPage(1);
      setNotice(`Inventory ready: ${data.count} supported files found.`);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  }

  async function doAnalyze() {
    if (!path.trim()) {
      setError('Choose or enter a folder path first.');
      return;
    }

    setBusy('analyze');
    setError('');
    setNotice('');

    try {
      const data = await call('/analyze', {
        method: 'POST',
        body: JSON.stringify({
          folder_path: path,
          threshold,
          filename_threshold: 0.72
        })
      });

      setResult(data);
      setBaseline(data.before);

      setScan({
        records: data.records,
        summary: data.before,
        errors: data.scan_errors

      });
      setInventoryPage(1);
      setNotice('Analysis completed successfully.');
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  }



async function saveCompletedScan({
  folderName,
  scanResults,
  recoveryCode
}) {
  const response = await fetch(
    "http://127.0.0.1:8000/api/history",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Recovery-Code": recoveryCode
      },
      body: JSON.stringify({
        folder_name: folderName,
        total_files: scanResults.total_files ?? 0,
        exact_duplicates:
          scanResults.exact_duplicates?.length ?? 0,
        near_duplicates:
          scanResults.near_duplicates?.length ?? 0,
        storage_savings:
          scanResults.storage_savings ?? "0 B",
        scan_results: scanResults
      })
    }
  );

  const [scanHistory, setScanHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [selectedSavedScan, setSelectedSavedScan] = useState(null);

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.detail || "Could not save scan history"
    );
  }

  return data;
}

  async function deleteOne(suggestion) {
    const confirmed = window.confirm(
      `Delete this exact duplicate?\n\n${suggestion.file_path}\n\n` +
      `Retained copy:\n${suggestion.keep_file_path}\n\n` +
      'This permanently deletes the selected file.'
    );

    if (!confirmed) return;

    setDeleting(suggestion.file_path);
    setError('');
    setNotice('');

    try {
      const deleted = await call('/delete', {
        method: 'DELETE',
        body: JSON.stringify({
          folder_path: path,
          file_path: suggestion.file_path,
          keep_file_path: suggestion.keep_file_path
        })
      });

      // Re-analyse the folder after deletion.
      const updated = await call('/analyze', {
        method: 'POST',
        body: JSON.stringify({
          folder_path: path,
          threshold,
          filename_threshold: 0.72
        })
      });

      // Keep the original pre-cleanup baseline.
      setBaseline(previous => previous || updated.before);
      setResult(updated);

      setScan({
        records: updated.records,
        summary: updated.before,
        errors: updated.scan_errors
      });

      setNotice(
        `${deleted.message} Freed ${size(deleted.bytes_freed)}. ` +
        'Inventory, cleanup suggestions and charts have been refreshed.'
      );

      // Move the page to the updated storage comparison.
      // The short delay lets React finish updating the chart data first.
      window.setTimeout(() => {
        document.getElementById('insights')?.scrollIntoView({
          behavior: 'smooth',
          block: 'start'
        });
      }, 250);

    } catch (e) {
      setError(e.message);
    } finally {
      setDeleting('');
    }
  }

  function exportReport() {
    if (!result) return;

    const blob = new Blob(
      [JSON.stringify(result, null, 2)],
      { type: 'application/json' }
    );

    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'grpdup-file-intelligence-report.json';
    anchor.click();
    URL.revokeObjectURL(url);
  }

  const before = baseline || result?.before;
  const actualAfter = scan?.summary;

  const beforeAfter = [
    {
      name: 'Before cleanup',
      files: before?.file_count ?? 0,
      storage: before?.total_bytes ?? 0
    },
    {
      name: 'Current storage',
      files: actualAfter?.file_count ?? 0,
      storage: actualAfter?.total_bytes ?? 0
    }
  ];

  const storagePie = [
    {
      name: 'Current storage',
      value: actualAfter?.total_bytes ?? 0
    },
    {
      name: 'Potential recovery',
      value: result?.potential_recovery_bytes ?? 0
    }
  ];

  const pairs = result?.pairs || [];
  const suggestions = result?.suggestions || [];

  return (
    <div className="app-shell">
      <div className="ambient ambient-a" />
      <div className="ambient ambient-b" />
      <div className="grid-overlay" />

      <header className="topbar">
        <a href="#top" className="topbar-brand">
          <img
            src={logo}
            alt="GrpDup Logo"
            className="topbar-logo"
          />

          <span className="topbar-brand-name">GrpDup</span>
          <span className="topbar-brand-subtitle">FILE INTELLIGENCE</span>
        </a>

        <nav>
          <a href="#workspace" onClick={e => {
            e.preventDefault();
            goToSection('workspace');
          }}>Workspace</a>

          <a href="#inventory" onClick={e => {
            e.preventDefault();
            goToSection('inventory');
          }}>Inventory</a>

          <a href="#cleanup" onClick={e => {
            e.preventDefault();
            goToSection('cleanup');
          }}>Cleanup</a>

          <a href="#insights" onClick={e => {
            e.preventDefault();
            goToSection('insights');
          }}>Insights</a>
        </nav>

        <span className="local-pill">
          <i /> LOCAL ANALYSIS
        </span>
      </header>

      <main id="top">
        <section className="hero">
          <div className="hero-copy">
            <div className="eyebrow">
              <span /> INTELLIGENT FILE AUDIT · V2.0
            </div>

            <h1>GrpDup</h1>

            <p>Intelligent File Analysis and Duplicate Management</p>

            <div className="hero-actions">
              <button
                className="primary-btn"
                onClick={() => goToSection('workspace')}
              >
                Open workspace ↗
              </button>

              <div className="secure-note">
                <ShieldCheck size={16} />
                Files stay on your computer
              </div>
            </div>

            <div className="hero-metrics">
              <div><b>01</b><span>Inventory</span></div>
              <div><b>02</b><span>Compare</span></div>
              <div><b>03</b><span>Review & verify</span></div>
            </div>
          </div>

          <div className="hero-art">
            <div className="orbit orbit-one" />
            <div className="orbit orbit-two" />
            <div className="orb-core">
              <div className="orb-inner">
                <Files size={48} />
                <span>GRPDUP</span>
              </div>
            </div>

            <div className="float-card float-one">
              <FileImage size={17} />
              <span>IMAGE MATCH</span>
              <b>ACTIVE</b>
            </div>

            <div className="float-card float-two">
              <Activity size={17} />
              <span>CONTENT SCAN</span>
              <b>ACTIVE</b>
            </div>

            <div className="spark spark-one" />
            <div className="spark spark-two" />
          </div>
        </section>

        <section className="workspace section" id="workspace">
          <div className="section-head">
            <div>
              <div className="overline">01 / SCAN WORKSPACE</div>
              <h2>Start with your folder.</h2>
              <p>
                Select a local directory. Inventory and duplicate
                analysis are separate steps.
              </p>
            </div>
            <div className="section-index">01</div>
          </div>

          <div className="scan-card">
            <label htmlFor="folder">FOLDER LOCATION</label>

            <div className="path-control">
              <FolderOpen />
              <input
                id="folder"
                value={path}
                onChange={e => {
                  setFilter(e.target.value);
                  setInventoryPage(1);
                }}
                placeholder="Paste a folder path"
              />

              <button
                className="ghost-btn"
                onClick={browse}
                disabled={!!busy}
              >
                Browse folder
              </button>
            </div>

            <div className="scan-options">
              <label className="range-label">
                Near-content similarity
                <b>{Math.round(threshold * 100)}%</b>

                <input
                  type="range"
                  min="0.5"
                  max="0.99"
                  step="0.01"
                  value={threshold}
                  onChange={e => setThreshold(Number(e.target.value))}
                />

                <small>
                  Lower values find more possible matches.
                  Review matches before acting.
                </small>
              </label>

              <div className="scan-buttons">
                <button
                  className="secondary-btn"
                  onClick={doScan}
                  disabled={!!busy || !path.trim()}
                >
                  {busy === 'scan'
                    ? <LoaderCircle className="spin" />
                    : <Files />}
                  Scan inventory
                </button>

                <button
                  className="primary-btn"
                  onClick={doAnalyze}
                  disabled={!!busy || !path.trim()}
                >
                  {busy === 'analyze'
                    ? <LoaderCircle className="spin" />
                    : <ScanSearch />}
                  Analyze duplicates
                </button>
              </div>
            </div>
          </div>

          {error && (
            <div className="alert error">
              <TriangleAlert size={18} />
              {error}
            </div>
          )}

          {notice && (
            <div className="alert success">
              <Check size={18} />
              {notice}
            </div>
          )}
        </section>

        {scan && (
          <section className="section" id="inventory">
            <div className="section-head">
              <div>
                <div className="overline">02 / FILE INVENTORY</div>
                <h2>Your storage, mapped.</h2>
                <p>All supported files discovered in the selected folder.</p>
              </div>

              <span className="live-tag">INVENTORY READY</span>
            </div>

            <div className="stat-grid">
              <Stat
                icon={<Files />}
                label="Files found"
                value={scan.summary?.file_count ?? records.length}
              />

              <Stat
                icon={<HardDrive />}
                label="Storage used"
                value={size(scan.summary?.total_bytes || 0)}
              />

              <Stat
                icon={<FileImage />}
                label="File formats"
                value={formats.length}
              />

              <Stat
                icon={<ScanSearch />}
                label="Matched pairs"
                value={result?.pairs?.length ?? '—'}
              />
            </div>

            <div className="panel inventory-panel">
              <div className="panel-top">
                <div>
                  <h3>File inventory</h3>
                  <p>
                    Search by filename or full path, or filter by format.
                  </p>
                </div>

                <div className="filter-tools">
                  <input
                    value={filter}
                    onChange={e => setFilter(e.target.value)}
                    placeholder="Search files..."
                  />

                  <select
                    value={formatFilter}
                    onChange={e => {
                    setFormatFilter(e.target.value);
                    setInventoryPage(1);
                  }}
                  >
                    <option>All</option>
                    {formats.map(format => (
                      <option key={format} value={format}>
                        {format}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="table-scroll">
                <table className="inventory-table">
                  <thead>
                    <tr>
                      <th>FILE NAME / LOCATION</th>
                      <th>FORMAT</th>
                      <th>SIZE</th>
                      <th>MODIFIED</th>
                      <th>CONTENT</th>
                    </tr>
                  </thead>

                  <tbody>
                    {paginatedRecords.map(record => (
                      <tr key={record.path}>
                        <td>
                          <div className="file-name">
                            <span className="file-symbol">
                              {record.is_image
                                ? <ImageIcon size={16} />
                                : <Files size={16} />}
                            </span>

                            <div>
                              <b>{record.name}</b>
                              <small>{record.path}</small>
                            </div>
                          </div>
                        </td>

                        <td>
                          <span className="format-tag">
                            {(record.format || 'unknown').toUpperCase()}
                          </span>
                        </td>

                        <td>{size(record.size_bytes)}</td>
                        <td>{record.modified || '—'}</td>

                        {/* BUTTON IS INTENTIONALLY INSIDE THE CONTENT CELL */}
                        <td className="content-cell">
                          <div className="content-cell-inner">
                            {record.content_preview ? (
                              <span
                                className="preview-text"
                                title={record.content_preview}
                              >
                                {record.content_preview}
                              </span>
                            ) : record.is_image ? (
                              <span className="muted">Image metadata</span>
                            ) : (
                              <span className="muted">
                                No text preview available
                              </span>
                            )}

                            <button
                              type="button"
                              className="view-btn"
                              onClick={() => viewFile(record)}
                              title={`Open ${record.name} in a new tab`}
                            >
                              <ExternalLink size={14} />
                              View Contents
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {totalInventoryPages > 0 && (
  <div className="pagination-container">

    <span className="pagination-info">
      Showing {startIndex + 1}–
      {Math.min(startIndex + INVENTORY_PAGE_SIZE, filtered.length)}
      {" "}of {filtered.length} files
    </span>

    <div className="pagination-buttons">

      <button
        className="pagination-btn"
        onClick={() =>
          setInventoryPage(prev => Math.max(prev - 1, 1))
        }
        disabled={inventoryPage === 1}
      >
        Previous
      </button>

      <span className="pagination-current">
        Page {inventoryPage} of {totalInventoryPages}
      </span>

      <button
        className="pagination-btn"
        onClick={() =>
          setInventoryPage(prev =>
            Math.min(prev + 1, totalInventoryPages)
          )
        }
        disabled={inventoryPage === totalInventoryPages}
      >
        Next
      </button>

    </div>
  </div>
)}
                {filtered.length === 0 && (
                  <div className="empty">
                    No files match this filter.
                  </div>
                )}

                
              </div>
            </div>

            <div className="format-panel panel">
              <div className="panel-top">
                <div>
                  <h3>Storage by file format</h3>
                  <p>
                    Number of files and storage used by each format.
                  </p>
                </div>
              </div>

              <div className="format-chart">
                <ResponsiveContainer width="100%" height={250}>
                  <BarChart data={formatData}>
                    <CartesianGrid
                      stroke="#344361"
                      strokeDasharray="3 5"
                      vertical={false}
                    />

                    <XAxis
                      dataKey="name"
                      tick={chartText}
                      tickLine={{ stroke: '#dce8ff' }}
                      axisLine={{ stroke: '#dce8ff' }}
                    />

                    <YAxis
                      tick={chartText}
                      tickLine={{ stroke: '#dce8ff' }}
                      axisLine={{ stroke: '#dce8ff' }}
                      tickFormatter={value => size(value)}
                    />

                    <Tooltip
                      contentStyle={tooltipStyle}
                      labelStyle={{ color: '#ffffff' }}
                      itemStyle={{ color: '#ffffff' }}
                      formatter={value => size(value)}
                    />

                    <Bar
                      dataKey="bytes"
                      name="Storage"
                      radius={[7, 7, 0, 0]}
                    >
                      {formatData.map((item, index) => (
                        <Cell
                          key={item.name}
                          fill={[
                            '#68e0cf',
                            '#7b8cff',
                            '#c28bff',
                            '#f2b76c',
                            '#6bb6ff'
                          ][index % 5]}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </section>
        )}

        {result && (
          <>
            <section className="section" id="results">
              <div className="section-head">
                <div>
                  <div className="overline">03 / DUPLICATE INTELLIGENCE</div>
                  <h2>What matches — and why.</h2>
                  <p>
                    Filename similarity and content similarity
                    are classified separately.
                  </p>
                </div>

                <button className="outline-btn" onClick={exportReport}>
                  <ArrowDownToLine size={16} />
                  Export report
                </button>
              </div>

              <div className="match-grid">
                <Match
                  label="Exact content"
                  value={pairCounts.exact}
                  tone="mint"
                  detail="Byte-identical files"
                />

                <Match
                  label="Near content"
                  value={pairCounts.near}
                  tone="purple"
                  detail="Similar text or image appearance"
                />

                <Match
                  label="Contains"
                  value={pairCounts.contains}
                  tone="blue"
                  detail="One text contains the other"
                />

                <Match
                  label="Filename only"
                  value={pairCounts.filename}
                  tone="amber"
                  detail="Similar names; content differs or unavailable"
                />
              </div>

              <div className="panel results-panel">
                <div className="panel-top">
                  <div>
                    <h3>Matched file pairs</h3>
                    <p>Choose a category to inspect the evidence.</p>
                  </div>

                  <span className="count-tag">
                    {pairs.length} PAIRS
                  </span>
                </div>

                <div className="tabs">
                  {[
                    ['all', 'All matches'],
                    ['exact', 'Exact'],
                    ['near', 'Near'],
                    ['contains', 'Contains'],
                    ['filename_only', 'Filename only']
                  ].map(([value, label]) => (
                    <button
                      key={value}
                      className={activeTab === value ? 'active' : ''}
                      onClick={() => setActiveTab(value)}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>FILE A</th>
                        <th>FILE B</th>
                        <th>CLASSIFICATION</th>
                        <th>CONTENT</th>
                        <th>FILENAME</th>
                      </tr>
                    </thead>

                    <tbody>
                      {pairs
                        .filter(pair =>
                          activeTab === 'all' ||
                          pair.relation === activeTab
                        )
                        .slice(0, 300)
                        .map((pair, index) => (
                          <tr key={`${pair.a}-${pair.b}-${index}`}>
                            <td className="path-cell">{pair.a}</td>
                            <td className="path-cell">{pair.b}</td>
                            <td>
                              <Relation relation={pair.relation} />
                            </td>
                            <td>
                              {Math.round((pair.similarity || 0) * 100)}%
                            </td>
                            <td>
                              {Math.round(
                                (pair.filename_similarity || 0) * 100
                              )}%
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>

                  {pairs.filter(pair =>
                    activeTab === 'all' ||
                    pair.relation === activeTab
                  ).length === 0 && (
                    <div className="empty">
                      No matches in this category.
                    </div>
                  )}
                </div>
              </div>
            </section>

            <section className="section" id="cleanup">
              <div className="section-head">
                <div>
                  <div className="overline">04 / CLEANUP REVIEW</div>
                  <h2>Review before you remove.</h2>
                  <p>
                    Only byte-for-byte identical files are offered
                    with a delete action.
                  </p>
                </div>

                <span className="live-tag">
                  USER CONFIRMATION REQUIRED
                </span>
              </div>

              <div className="cleanup-summary">
                <div>
                  <span>Deletion candidates</span>
                  <b>{suggestions.length}</b>
                </div>

                <div>
                  <span>Potential space recovery</span>
                  <b>{size(result.potential_recovery_bytes || 0)}</b>
                </div>

                <div>
                  <span>Near / filename matches</span>
                  <b>
                    {pairCounts.near +
                      pairCounts.filename +
                      pairCounts.contains}
                  </b>
                </div>
              </div>

              <div className="panel cleanup-panel">
                {suggestions.length ? (
                  <div className="suggestion-list">
                    {suggestions.map(suggestion => (
                      <div
                        className="suggestion"
                        key={suggestion.file_path}
                      >
                        <div className="suggestion-icon">
                          <Trash2 />
                        </div>

                        <div className="suggestion-main">
                          <b>{suggestion.file_name}</b>
                          <small>{suggestion.file_path}</small>
                          <p>{suggestion.reason}</p>

                          <div className="keep-line">
                            <Check size={14} />
                            Keep: {suggestion.keep_file_path}
                          </div>
                        </div>

                        <div className="suggestion-side">
                          <span>{size(suggestion.size_bytes)}</span>

                          <button
                            className="delete-btn"
                            disabled={!!deleting}
                            onClick={() => deleteOne(suggestion)}
                          >
                            {deleting === suggestion.file_path
                              ? <LoaderCircle className="spin" />
                              : <Trash2 size={15} />}
                            Delete duplicate
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="empty success-empty">
                    <ShieldCheck size={28} />
                    <b>No byte-identical duplicate files found.</b>
                    <span>
                      Near-content and filename-only matches
                      may still need manual review.
                    </span>
                  </div>
                )}
              </div>

              <div className="safety-note">
                <TriangleAlert size={17} />
                <span>
                  Deletion is permanent. GrpDup verifies that the
                  selected file and retained copy still have identical
                  SHA-256 hashes before deleting. The folder is
                  analysed again after deletion.
                </span>
              </div>
            </section>

            <section className="section" id="insights">
              <div className="section-head">
                <div>
                  <div className="overline">05 / STORAGE INSIGHTS</div>
                  <h2>Measure the difference.</h2>
                  <p>
                    Compare original storage with the current
                    folder state after cleanup.
                  </p>
                </div>
              </div>

              <div className="insight-grid">
                <div className="panel chart-panel">
                  <h3>Before vs current storage</h3>
                  <p>
                    File count and total storage from the folder scan.
                  </p>

                  <ResponsiveContainer width="100%" height={270}>
                    <BarChart
                      data={beforeAfter}
                      margin={{ top: 15, right: 20, left: 10, bottom: 5 }}
                    >
                      <CartesianGrid
                        stroke="#344361"
                        strokeDasharray="3 5"
                        vertical={false}
                      />

                      <XAxis
                        dataKey="name"
                        tick={chartText}
                        tickLine={{ stroke: '#dce8ff' }}
                        axisLine={{ stroke: '#dce8ff' }}
                      />

                      <YAxis
                        yAxisId="left"
                        tick={chartText}
                        tickLine={{ stroke: '#dce8ff' }}
                        axisLine={{ stroke: '#dce8ff' }}
                      />

                      <YAxis
                        yAxisId="right"
                        orientation="right"
                        tick={chartText}
                        tickLine={{ stroke: '#dce8ff' }}
                        axisLine={{ stroke: '#dce8ff' }}
                        tickFormatter={value => size(value)}
                      />

                      <Tooltip
                        contentStyle={tooltipStyle}
                        labelStyle={{ color: '#ffffff' }}
                        itemStyle={{ color: '#ffffff' }}
                        formatter={(value, name) =>
                          name === 'Storage bytes' ? size(value) : value
                        }
                      />

                      <Bar
                        yAxisId="left"
                        dataKey="files"
                        name="Files"
                        fill="#7b8cff"
                        radius={[7, 7, 0, 0]}
                      />

                      <Bar
                        yAxisId="right"
                        dataKey="storage"
                        name="Storage bytes"
                        fill="#68e0cf"
                        radius={[7, 7, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>

                  <div className="chart-caption">
                    <span>
                      <i className="legend-dot lavender" />
                      File count
                    </span>
                    <span>
                      <i className="legend-dot mint" />
                      Storage bytes
                    </span>
                  </div>
                </div>

                <div className="panel chart-panel">
                  <h3>Storage composition</h3>
                  <p>
                    Current storage and potential duplicate
                    bytes eligible for review.
                  </p>

                  <div className="donut-wrap">
                    <ResponsiveContainer width="100%" height={230}>
                      <PieChart>
                        <Pie
                          data={storagePie}
                          dataKey="value"
                          nameKey="name"
                          innerRadius={65}
                          outerRadius={94}
                          paddingAngle={4}
                          stroke="none"
                        >
                          {storagePie.map((item, index) => (
                            <Cell
                              key={item.name}
                              fill={index ? '#c28bff' : '#68e0cf'}
                            />
                          ))}
                        </Pie>

                        <Tooltip
                          contentStyle={tooltipStyle}
                          labelStyle={{ color: '#ffffff' }}
                          itemStyle={{ color: '#ffffff' }}
                          formatter={value => size(value)}
                        />
                      </PieChart>
                    </ResponsiveContainer>

                    <div className="donut-center">
                      <b>
                        {size(result.potential_recovery_bytes || 0)}
                      </b>
                      <span>Potential recovery</span>
                    </div>
                  </div>

                  <div className="chart-caption">
                    <span>
                      <i className="legend-dot mint" />
                      Current storage
                    </span>
                    <span>
                      <i className="legend-dot purple" />
                      Potential recovery
                    </span>
                  </div>
                </div>
              </div>
            </section>
          </>
        )}

        <footer>
        <div className="brand">
          <img
            src="/images/logo.jpg"
            alt="GrpDup Logo"
            className="brand-logo"
          />

          <div className="brand-text">
            <h1>GrpDup</h1>
            <p>Intelligent File Analysis</p>
          </div>
        </div>

          <span>
            Local-first file intelligence · Review every deletion
          </span>

          <a href="#top">Back to top ↑</a>
        </footer>
      </main>
    </div>
  );
}


function Stat({ icon, label, value }) {
  return (
    <div className="stat-card">
      <span>{icon}</span>
      <small>{label}</small>
      <b>{value}</b>
    </div>
  );
}

function Match({ label, value, tone, detail }) {
  return (
    <div className={`match-card ${tone}`}>
      <small>{label}</small>
      <b>{value}</b>
      <span>{detail}</span>
    </div>
  );
}

function Relation({ relation }) {
  const labels = {
    exact: 'Exact content',
    near: 'Near content',
    contains: 'Contains',
    filename_only: 'Filename only'
  };

  return (
    <span className={`relation ${relation}`}>
      {labels[relation] || relation}
    </span>
  );
}
