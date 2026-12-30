import { CircleCheck, Info, TriangleAlert } from 'lucide-react';
import { slideAt } from '../../slides/defaults';
import { slideName } from '../../slides/names';
import { useFindings, useSlidesApp, useSlideshow } from './context';

export function CheckPanel() {
  const { select } = useSlidesApp();
  const project = useSlideshow();
  const findings = useFindings();
  return (
    <div className="panel-page">
      <h2 tabIndex={-1}>Check</h2>
      <p className="lead">How this slideshow compares with our playbook. You can export at any time.</p>
      {findings.length === 0
        ? <p className="finding"><CircleCheck aria-hidden="true" /><span>Everything follows the playbook.</span></p>
        : (
          <ul className="findings" aria-label="Check list">
            {findings.map((f) => (
              <li key={`${f.id}-${f.slides.map((r) => r.in + r.at).join()}`} className={`finding finding-${f.tone}`} data-check={f.id}>
                {f.tone === 'warning' ? <TriangleAlert aria-label="Warning" /> : <Info aria-label="Reminder" />}
                <div>
                  <p>{f.message}</p>
                  {f.slides.length > 0 && (
                    <div className="finding-slides">
                      {f.slides.map((ref) => <button key={ref.in + ref.at} type="button" className="link" onClick={() => select(slideAt(project, ref)!.id, true)}>{slideName(project, ref)}</button>)}
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
    </div>
  );
}
