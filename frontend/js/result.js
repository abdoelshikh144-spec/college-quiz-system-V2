// Result Presentation and Comprehensive Answers Review Logic
// Reference-Driven Design Implementation (Score Circle & 4 Colorful Stat Cards)

document.addEventListener('DOMContentLoaded', async () => {
  const params = new URLSearchParams(window.location.search);
  const resultId = params.get('resultId');
  const studentId = params.get('studentId') || '';

  const loadingIndicator = document.getElementById('loadingIndicator');
  const resultContent = document.getElementById('resultContent');

  let currentResultData = null;

  if (!resultId) {
    loadingIndicator.textContent = 'No examination result ID provided. Please return to the home page.';
    loadingIndicator.className = 'alert alert-danger';
    return;
  }

  function renderAnswersReview(answersList, lang) {
    const answersContainer = document.getElementById('answersReviewContainer');
    answersContainer.innerHTML = '';

    answersList.forEach((item, index) => {
      const qNum = index + 1;
      const isCorrect = item.isCorrect === true;

      const card = document.createElement('div');
      card.className = `review-item ${isCorrect ? 'correct' : 'wrong'}`;

      // Card Header
      const headerDiv = document.createElement('div');
      headerDiv.style.display = 'flex';
      headerDiv.style.justifyContent = 'space-between';
      headerDiv.style.alignItems = 'center';
      headerDiv.style.marginBottom = '10px';

      const qTitle = document.createElement('span');
      qTitle.style.fontWeight = '700';
      qTitle.style.fontSize = '0.95rem';
      qTitle.style.color = '#ffffff';
      qTitle.textContent = `${t('questionCount')} ${qNum} ${t('ofTotal')} ${answersList.length}`;

      const badge = document.createElement('span');
      badge.className = isCorrect ? 'badge badge-success' : 'badge badge-danger';
      badge.textContent = isCorrect ? t('answerCorrectBadge') : t('answerWrongBadge');

      headerDiv.appendChild(qTitle);
      headerDiv.appendChild(badge);
      card.appendChild(headerDiv);

      // Question Text
      const qText = document.createElement('h4');
      qText.style.fontSize = '1.05rem';
      qText.style.fontWeight = '600';
      qText.style.marginBottom = '14px';
      qText.style.color = 'var(--text-light)';
      qText.textContent = getLocalizedText(item.questionText, lang);
      card.appendChild(qText);

      // Options List
      const optionsBox = document.createElement('div');
      optionsBox.style.display = 'flex';
      optionsBox.style.flexDirection = 'column';
      optionsBox.style.gap = '0.45rem';
      optionsBox.style.marginBottom = '10px';

      const studentSelected = item.selectedOption;
      const correctOpt = item.correctOption;
      const localizedOptions = getLocalizedOptions(item.options, lang);

      localizedOptions.forEach((optText, optIdx) => {
        const optRow = document.createElement('div');
        optRow.className = 'review-option';

        const isThisCorrect = optIdx === correctOpt;
        const isThisStudentChoice = optIdx === studentSelected;

        let labelSuffix = '';

        if (isThisCorrect && isThisStudentChoice) {
          optRow.className = 'review-option is-correct';
          labelSuffix = ` [${t('yourAnswer')} ${t('answerCorrectBadge')}]`;
        } else if (isThisCorrect) {
          optRow.className = 'review-option is-correct';
          labelSuffix = ` [${t('correctAnswer')}]`;
        } else if (isThisStudentChoice) {
          optRow.className = 'review-option is-wrong-selection';
          labelSuffix = ` [${t('yourAnswer')} ${t('answerWrongBadge')}]`;
        }

        optRow.textContent = `${String.fromCharCode(65 + optIdx)}. ${optText}${labelSuffix}`;
        optionsBox.appendChild(optRow);
      });

      card.appendChild(optionsBox);

      // Unanswered note if applicable
      if (studentSelected === null || studentSelected === undefined) {
        const unansweredNote = document.createElement('div');
        unansweredNote.style.color = 'var(--card-red)';
        unansweredNote.style.fontSize = '0.85rem';
        unansweredNote.style.fontWeight = '600';
        unansweredNote.style.marginTop = '0.5rem';
        unansweredNote.textContent = t('unansweredQuestion');
        card.appendChild(unansweredNote);
      }

      answersContainer.appendChild(card);
    });
  }

  function displayFullResult(result) {
    currentResultData = result;
    const lang = getLang();

    // Render Student & Subject Details
    const resStudentName = document.getElementById('resStudentName');
    const resStudentId = document.getElementById('resStudentId');
    const resDepartment = document.getElementById('resDepartment');
    const resSubject = document.getElementById('resSubject');

    if (resStudentName) resStudentName.textContent = result.studentName;
    if (resStudentId) resStudentId.textContent = result.studentId;
    if (resDepartment) resDepartment.textContent = result.department;
    if (resSubject) resSubject.textContent = `${result.subjectCode} - ${result.subjectName}`;

    // Render Dynamic Score & Metrics
    const scoreVal = document.getElementById('resScore');
    if (scoreVal) scoreVal.textContent = `${result.score}/${result.total}`;

    const percentageVal = document.getElementById('resPercentage');
    if (percentageVal) percentageVal.textContent = `${result.percentage}%`;

    const passRateVal = document.getElementById('resPassRate');
    if (passRateVal) passRateVal.textContent = `${result.passingPercentage}%`;

    // Dynamic Counts
    const answersList = result.answers || [];
    const correctCount = result.correctCount !== undefined
      ? result.correctCount
      : answersList.filter((a) => a.isCorrect === true).length;

    const incorrectCount = result.incorrectCount !== undefined
      ? result.incorrectCount
      : answersList.filter((a) => a.selectedOption !== null && a.selectedOption !== undefined && a.isCorrect === false).length;

    const unansweredCount = result.unansweredCount !== undefined
      ? result.unansweredCount
      : answersList.filter((a) => a.selectedOption === null || a.selectedOption === undefined).length;

    document.getElementById('resTotalCount').textContent = String(result.total);
    document.getElementById('resCorrectCount').textContent = String(correctCount);
    document.getElementById('resIncorrectCount').textContent = String(incorrectCount);
    document.getElementById('resUnansweredCount').textContent = String(unansweredCount);

    // Status Badge & Circular Score
    const statusBadgeContainer = document.getElementById('resultStatusBadge');
    const scoreCircle = document.getElementById('scoreCircle');
    const scoreMessage = document.getElementById('scoreMessage');
    const isPass = result.status === 'Pass';

    if (isPass) {
      if (statusBadgeContainer) {
        statusBadgeContainer.innerHTML = `<span class="badge badge-success" style="font-size: 0.95rem; padding: 0.45rem 1.25rem;">${t('passStatus')}</span>`;
      }
      if (scoreCircle) {
        scoreCircle.className = 'score-circle pass';
        scoreCircle.style.borderColor = 'var(--cyan-primary)';
      }
      if (scoreMessage) {
        scoreMessage.textContent = lang === 'ar'
          ? `تهانينا! لقد اجتزت هذا الاختبار بنجاح بنسبة ${result.percentage}%`
          : `Congratulations! You have passed this test with ${result.percentage}%`;
      }
    } else {
      if (statusBadgeContainer) {
        statusBadgeContainer.innerHTML = `<span class="badge badge-danger" style="font-size: 0.95rem; padding: 0.45rem 1.25rem;">${t('failStatus')}</span>`;
      }
      if (scoreCircle) {
        scoreCircle.className = 'score-circle fail';
        scoreCircle.style.borderColor = 'var(--card-red)';
      }
      if (scoreMessage) {
        scoreMessage.textContent = lang === 'ar'
          ? `حصلت على نسبة ${result.percentage}%. استمر في المذاكرة وحاول مرة أخرى!`
          : `You scored ${result.percentage}%. Keep studying and try again!`;
      }
    }

    // Submission Type
    const submissionTypeEl = document.getElementById('resSubmissionType');
    if (submissionTypeEl) {
      const isAutoExpired = result.submissionType === 'Auto_Expired';
      submissionTypeEl.textContent = isAutoExpired ? t('autoExpiredSubmission') : t('manualSubmission');
    }

    // Render Answers Review
    renderAnswersReview(answersList, lang);

    loadingIndicator.style.display = 'none';
    resultContent.style.display = 'block';
  }

  try {
    const url = `/api/exams/result/${encodeURIComponent(resultId)}?studentId=${encodeURIComponent(studentId)}`;
    const res = await fetch(url);
    const data = await res.json();

    if (!res.ok || !data.success) {
      throw new Error(data.message || 'Failed to retrieve examination result');
    }

    displayFullResult(data.result);
  } catch (err) {
    console.error('Result Page Error:', err);
    loadingIndicator.textContent = `Error: ${err.message}`;
    loadingIndicator.className = 'alert alert-danger';
  }

  // Language Change Listener: Re-render with new language
  window.addEventListener('app_language_changed', () => {
    if (currentResultData) {
      displayFullResult(currentResultData);
    }
  });
});
