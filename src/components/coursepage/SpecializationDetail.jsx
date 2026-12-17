import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Briefcase, Building2, ChevronRight, Clock, Route as RouteIcon, Trophy } from 'lucide-react';
import { slugify } from '../../features/learn/catalog';
import { IssueCertificateButton } from '../../features/learn/certificates';
import PathwayPanel from '../../features/pathway/PathwayPanel';
import { useTracks } from '../../features/simulator/api';
import '../../features/pathway/pathway.css';
import './specializationDetail.css';

import AI from '../../assets/specializationpage/AI.jpg';
import Cloud from '../../assets/specializationpage/cloud.jpg';
import Cyber from '../../assets/specializationpage/cyber.jpg';
import Data from '../../assets/specializationpage/data.jpg';
import IOT from '../../assets/specializationpage/iot.jpg';
import Blockchain from '../../assets/specializationpage/blockchain.jpg';
import Robotics from '../../assets/specializationpage/robotics.jpg';
import Quantum from '../../assets/specializationpage/quantum.jpg';
import ARVR from '../../assets/specializationpage/ar-vr.jpg';
import Autonomous from '../../assets/specializationpage/autonomous.jpg';
import Bioinformatics from '../../assets/specializationpage/bioinformatics.jpg';
import Embedded from '../../assets/specializationpage/embedded.jpg';
import Networks from '../../assets/specializationpage/networks.jpg';
import GameDev from '../../assets/specializationpage/game-dev.jpg';
import Graphics from '../../assets/specializationpage/graphics.jpg';
import DevOps from '../../assets/specializationpage/devops.jpg';

const imageMap = {
  'Artificial Intelligence': AI,
  'Cloud Computing': Cloud,
  Cybersecurity: Cyber,
  'Data Science': Data,
  'Internet of Things': IOT,
  'Blockchain Development': Blockchain,
  'Robotics Engineering': Robotics,
  'Quantum Computing': Quantum,
  'Augmented Reality/Virtual Reality': ARVR,
  'Autonomous Systems': Autonomous,
  Bioinformatics,
  'Embedded Systems': Embedded,
  'Computer Networks': Networks,
  'Game Development': GameDev,
  'Computer Graphics': Graphics,
  'DevOps Engineering': DevOps,
};

const monogram = (name) => String(name).split(/\s+/).map((word) => word[0]).join('').slice(0, 2).toUpperCase();

/**
 * Specialization detail (PLAN §8 V3, pathway part): lavender hero band → hybrid pathway → courses → phases →
 * careers → employers. Works through both /specializations/:slug and the old /specialization/:id.
 */
const SpecializationDetail = () => {
  const { id, slug } = useParams();
  const key = id || slug;
  const navigate = useNavigate();
  const [specialization, setSpecialization] = useState(null);
  const [loading, setLoading] = useState(true);
  const { data: tracks = [] } = useTracks();

  useEffect(() => {
    let stop = false;
    fetch('/specializations.json')
      .then((response) => response.json())
      .then((data) => {
        if (stop) return;
        const found = data.specializations.find((spec) => String(spec.id) === String(key) || slugify(spec.name) === String(key));
        if (found) setSpecialization(found);
        else navigate('/specializations', { replace: true });
      })
      .catch(() => !stop && navigate('/specializations', { replace: true }))
      .finally(() => !stop && setLoading(false));
    return () => {
      stop = true;
    };
  }, [key, navigate]);

  if (loading) {
    return (
      <main className="sd-page" aria-busy="true">
        <div className="sd-wrap">
          <div className="sd-hero sd-skeleton" />
        </div>
      </main>
    );
  }
  if (!specialization) return null;

  const specSlug = slug || slugify(specialization.name);
  const track = tracks.find((item) => item.specId === specSlug);
  const phaseLink = (index) => (slug ? `/specializations/${slug}/phase/${index}` : `/specialization/${id}/pathway/${index}`);

  return (
    <main className="sd-page">
      <div className="sd-wrap">
        <Link className="sd-back" to="/specializations">
          <ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" /> All specializations
        </Link>

        <header className="sd-hero">
          <div className="sd-hero-text">
            <p className="sd-overline">Specialization · {specialization.duration}</p>
            <h1>{specialization.name}</h1>
            <p>{specialization.description}</p>
            <div className="sd-hero-actions">
              <Link className="sd-btn sd-btn--light" to={`/specializations/${specSlug}/plan`}>
                <RouteIcon size={16} strokeWidth={1.75} aria-hidden="true" /> Skip what you know
              </Link>
              {track ? (
                <Link className="sd-btn sd-btn--ghost" to={`/simulator/${track.id}`}>
                  <Briefcase size={16} strokeWidth={1.75} aria-hidden="true" /> See the job simulator
                </Link>
              ) : null}
            </div>
          </div>
          {imageMap[specialization.name] ? <img className="sd-hero-img" src={imageMap[specialization.name]} alt="" loading="lazy" /> : null}
        </header>

        <PathwayPanel slug={specSlug} />

        <section className="sd-card sd-cert" aria-labelledby="sd-cert-title">
          <Trophy size={24} strokeWidth={1.75} aria-hidden="true" />
          <div>
            <h2 id="sd-cert-title">Specialization certificate</h2>
            <p className="sd-muted">
              Issued when every course is completed or credited. It says honestly how many courses were credited through prior learning
              {track ? `, and it unlocks the ${track.title} simulator at ${track.company}` : ''}.
            </p>
          </div>
          <IssueCertificateButton kind="specialization" refId={specSlug} label="Issue certificate" />
        </section>

        <section className="sd-section" aria-labelledby="sd-courses">
          <h2 id="sd-courses">Courses in this specialization</h2>
          <ul className="sd-grid">
            {(specialization.courses || []).map((course, index) => (
              <li key={course.name || index} className="sd-card sd-course">
                <span className="sd-step">Course {index + 1}</span>
                <h3>{course.name || course}</h3>
                {course.duration ? (
                  <span className="sd-chip">
                    <Clock size={14} strokeWidth={1.75} aria-hidden="true" /> {course.duration}
                  </span>
                ) : null}
                {course.description ? <p className="sd-muted">{course.description}</p> : null}
              </li>
            ))}
          </ul>
        </section>

        <section className="sd-section" aria-labelledby="sd-phases">
          <h2 id="sd-phases">Learning pathway</h2>
          {Array.isArray(specialization.pathway) && specialization.pathway.length ? (
            <ol className="sd-phases">
              {specialization.pathway.map((phase, index) => (
                <li key={phase.phase || index}>
                  <Link className="sd-card sd-phase" to={phaseLink(index)} state={{ phase, specializationName: specialization.name }}>
                    <span className="sd-phase-num" aria-hidden="true">{index + 1}</span>
                    <span className="sd-phase-body">
                      <span className="sd-phase-head">
                        <strong>{phase.phase}</strong>
                        {phase.duration ? <span className="sd-chip">{phase.duration}</span> : null}
                      </span>
                      {phase.topics?.length ? (
                        <span className="sd-topics">
                          {phase.topics.map((topic) => <span key={topic} className="sd-topic">{topic}</span>)}
                        </span>
                      ) : null}
                    </span>
                    <ChevronRight size={20} strokeWidth={1.75} aria-hidden="true" className="sd-phase-go" />
                  </Link>
                </li>
              ))}
            </ol>
          ) : (
            <p className="sd-muted">No learning pathway information is available for this specialization yet.</p>
          )}
        </section>

        <div className="sd-two">
          <section className="sd-section" aria-labelledby="sd-careers">
            <h2 id="sd-careers">Career opportunities</h2>
            {specialization.careerPaths?.length ? (
              <ul className="sd-tags">
                {specialization.careerPaths.map((path) => (
                  <li key={path} className="sd-card sd-tag">
                    <Briefcase size={16} strokeWidth={1.75} aria-hidden="true" /> {path}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="sd-muted">No career information yet.</p>
            )}
            <p className="sd-muted">
              <Link to="/jobs">See jobs that pay enough to live on</Link>
            </p>
          </section>

          <section className="sd-section" aria-labelledby="sd-employers">
            <h2 id="sd-employers">Top employers hiring</h2>
            {specialization.companies?.length ? (
              <ul className="sd-tags">
                {specialization.companies.map((company) => (
                  <li key={company} className="sd-card sd-tag">
                    <span className="sd-logo" aria-hidden="true">{monogram(company)}</span> {company}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="sd-muted">
                <Building2 size={16} strokeWidth={1.75} aria-hidden="true" /> No employer information yet.
              </p>
            )}
          </section>
        </div>
      </div>
    </main>
  );
};

export default SpecializationDetail;
