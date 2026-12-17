import React, { useEffect, useState } from "react";
import { CONTENT_TYPES, createRecruiterContent } from "../../firebase/recruiterContent";

const JobInternshipModal = ({ onClose }) => {
  const [formData, setFormData] = useState({
    roleType: "Job",
    workType: "",
    position: "",
    company: "",
    mode: "",
    level: "",
    salary: "",
    salaryMax: "",
    salaryPeriod: "month",
    cityIds: [],
    qualification: "",
    experience: "",
    skills: [],
    rounds: "",
    applyBefore: "",
    description: "",
  });

  const [cities, setCities] = useState([]);

  useEffect(() => {
    fetch("/cities.json")
      .then((response) => response.json())
      .then((data) => setCities(data.cities || []))
      .catch(() => setCities([]));
  }, []);

  const toggleCity = (id) => {
    setFormData((current) => ({
      ...current,
      cityIds: current.cityIds.includes(id) ? current.cityIds.filter((item) => item !== id) : [...current.cityIds, id],
    }));
  };

  const skillOptions = ["JavaScript", "Python", "React", "Node.js", "Java", "C++", "Other"];

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData({
      ...formData,
      [name]: type === "checkbox" ? checked : value,
    });
  };

  const handleSkillSelect = (e) => {
    const selectedSkill = e.target.value;
    if (selectedSkill && !formData.skills.includes(selectedSkill)) {
      setFormData({ ...formData, skills: [...formData.skills, selectedSkill] });
    }
  };

  const removeSkill = (skill) => {
    setFormData({ ...formData, skills: formData.skills.filter((s) => s !== skill) });
  };

  const handleSubmit = async (e) => {
  e.preventDefault();

  try {
    await createRecruiterContent(CONTENT_TYPES.JOBS, {
      ...formData,
      title: formData.position,
      type: formData.workType,
      location: cities.filter((city) => formData.cityIds.includes(city.id)).map((city) => city.name).join(", "),
    });
    alert("Job/Internship successfully posted!");
    onClose();
  } catch (error) {
    console.error("Error posting job:", error.message);
    alert("Failed to post job. Try again.");
  }
};


  return (
    <form onSubmit={handleSubmit} style={formStyle}>
      <h2>Job / Internship Details</h2>
      
      <div style={sectionStyle}>
        <label style={labelStyle}>Hiring For:</label>
        <div>
          <input type="radio" name="roleType" value="Job" checked={formData.roleType === "Job"} onChange={handleChange} /> Job
          <input type="radio" name="roleType" value="Internship" checked={formData.roleType === "Internship"} onChange={handleChange} style={{ marginLeft: "10px" }} /> Internship
        </div>
      </div>

      <div style={sectionStyle}>
        <label style={labelStyle}>Domain:</label>
        <div>
          <input type="radio" name="workType" value="On-Site" checked={formData.workType === "On-Site"} onChange={handleChange} /> On-Site
          <input type="radio" name="workType" value="Part Time" checked={formData.workType === "Part Time"} onChange={handleChange} style={{ marginLeft: "10px" }} /> Part Time
        </div>
      </div>
      
      <div style={sectionStyle}>
        <label style={labelStyle}>Position:</label>
        <input type="text" name="position" placeholder="Enter Position Hiring For" style={inputStyle} onChange={handleChange} />
      </div>

      <div style={sectionStyle}>
        <label style={labelStyle}>Company:</label>
        <input type="text" name="company" placeholder="Enter Company Name" style={inputStyle} onChange={handleChange} />
      </div>

      <div style={sectionStyle}>
        <label style={labelStyle}>Mode:</label>
        <div>
          <input type="radio" name="mode" value="In Office" onChange={handleChange} /> In Office
          <input type="radio" name="mode" value="Work From Home" onChange={handleChange} style={{ marginLeft: "10px" }} /> Work From Home
          <input type="radio" name="mode" value="Hybrid" onChange={handleChange} style={{ marginLeft: "10px" }} /> Hybrid
        </div>
      </div>

      <div style={sectionStyle}>
        <label style={labelStyle}>Experience Level:</label>
        <select name="level" onChange={handleChange} style={inputStyle}>
          <option value="">Select Level</option>
          <option value="Junior Level">Junior Level</option>
          <option value="Senior Level">Senior Level</option>
        </select>
      </div>

      <div style={sectionStyle}>
        <label style={labelStyle} htmlFor="job-salary">Salary (INR):</label>
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          <input id="job-salary" type="number" name="salary" min="0" placeholder="Minimum" style={{ ...inputStyle, flex: "1 1 120px" }} onChange={handleChange} />
          <input type="number" name="salaryMax" min="0" placeholder="Maximum (optional)" aria-label="Maximum salary" style={{ ...inputStyle, flex: "1 1 120px" }} onChange={handleChange} />
          <select name="salaryPeriod" aria-label="Salary period" value={formData.salaryPeriod} onChange={handleChange} style={{ ...inputStyle, flex: "0 1 140px" }}>
            <option value="month">per month</option>
            <option value="year">per year (CTC)</option>
          </select>
        </div>
        <p style={{ margin: "4px 0 0", fontSize: "13px", color: "var(--n-600)" }}>Learners see whether this pays enough to live in the office city.</p>
      </div>

      <div style={sectionStyle}>
        <span style={labelStyle}>Office cities:</span>
        <div role="group" aria-label="Office cities" style={{ display: "flex", flexWrap: "wrap", gap: "6px 14px", maxHeight: "140px", overflowY: "auto", padding: "8px", border: "1px solid var(--n-300)", borderRadius: "10px" }}>
          {cities.length ? cities.map((city) => (
            <label key={city.id} style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "14px" }}>
              <input type="checkbox" checked={formData.cityIds.includes(city.id)} onChange={() => toggleCity(city.id)} /> {city.name}
            </label>
          )) : <span style={{ fontSize: "14px" }}>Loading cities…</span>}
        </div>
      </div>

      <div style={sectionStyle}>
        <label style={labelStyle}>Min. Qualification:</label>
        <select name="qualification" onChange={handleChange} style={inputStyle}>
          <option value="">Select Minimum Qualification Requirement</option>
          <option value="High School">High School</option>
          <option value="Undergraduate">Undergraduate</option>
          <option value="Postgraduate">Postgraduate</option>
          <option value="Doctorate">Doctorate</option>
        </select>
      </div>

      <div style={sectionStyle}>
        <label style={labelStyle}>Experience:</label>
        <input type="text" name="experience" placeholder="Experience Requirement" style={inputStyle} onChange={handleChange} />
      </div>
      
      <div style={sectionStyle}>
        <label style={labelStyle}>Required Skills:</label>
        <select onChange={handleSkillSelect} style={inputStyle}>
          <option value="">Select Primary Required Skills</option>
          {skillOptions.map((skill, index) => (
            <option key={index} value={skill}>{skill}</option>
          ))}
        </select>

        <div style={skillsContainer}>
          {formData.skills.map((skill, index) => (
            <span key={index} style={skillBadge}>
              {skill} <button type="button" style={removeButton} onClick={() => removeSkill(skill)}>X</button>
            </span>
          ))}
        </div>
      </div>
      
      <div style={sectionStyle}>
        <label style={labelStyle}>Total Rounds:</label>
        <input type="number" name="rounds" placeholder="Number of Rounds Conducted" style={inputStyle} onChange={handleChange} />
      </div>

      <div style={sectionStyle}>
        <label style={labelStyle}>Apply Before:</label>
        <input type="date" name="applyBefore" style={inputStyle} onChange={handleChange} />
      </div>
      
      <div style={sectionStyle}>
        <label style={labelStyle}>Description:</label>
        <textarea name="description" placeholder="Describe the Job and Expectation from the Job Seeker" style={{ ...inputStyle, height: "80px" }} onChange={handleChange}></textarea>
      </div>
      
      <button type="submit" style={buttonStyle}>CREATE</button>
      <button type="button" style={{ ...buttonStyle, background: "gray", marginTop: "10px" }} onClick={onClose}>CLOSE</button>
    </form>
  );
};

// Styles
const formStyle = { padding: "5px" };
const sectionStyle = { marginBottom: "15px" };
const labelStyle = { fontWeight: "bold", marginTop: "10px", marginBottom: "5px", display: "block" };
const inputStyle = {
  width: "100%",
  boxSizing: "border-box",
  padding: "8px",
  margin: "5px 0",
  border: "1px solid #ccc",
  borderRadius: "5px",
};
const buttonStyle = {
  background: "#0D47A1",
  color: "white",
  padding: "10px",
  border: "none",
  borderRadius: "5px",
  cursor: "pointer",
  fontWeight: "bold",
  width: "100%",
};
const skillsContainer = { marginTop: "10px", display: "flex", flexWrap: "wrap", gap: "5px" };
const skillBadge = {
  background: "#e0e0e0",
  padding: "5px 10px",
  borderRadius: "15px",
  display: "flex",
  alignItems: "center",
  gap: "5px",
};
const removeButton = {
  background: "grey",
  color: "white",
  border: "none",
  padding: "2px 5px",
  borderRadius: "50%",
  cursor: "pointer",
};


export default JobInternshipModal;