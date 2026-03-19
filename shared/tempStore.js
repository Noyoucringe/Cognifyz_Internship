const submissions = [];

function addSubmission(data) {
  const entry = {
    id: submissions.length + 1,
    ...data,
    createdAt: new Date().toLocaleString()
  };

  submissions.push(entry);
  return entry;
}

function getAllSubmissions() {
  return submissions;
}

module.exports = {
  addSubmission,
  getAllSubmissions
};
