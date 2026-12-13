/**
 * Images processed at build time into AVIF/WebP at several widths.
 * Sources are made from the originals by scripts/prepare-images.js (crop, redaction,
 * 1280 px wide, no metadata): edit the photo there and rerun it rather than editing files here.
 * Widths cap at the source size.
 */
import clubLogo from '@me/lib/images/club-logo.jpg?w=320;160&enhanced';
import club from '@me/lib/images/club.jpg?w=1280;960;640;400&enhanced';
import engineerDiplomaThumb from '@me/lib/images/engineer-diploma.jpg?w=800;640;400&enhanced';
import engineerDiploma from '@me/lib/images/engineer-diploma.jpg?w=1280;960;640;400&enhanced';
import house from '@me/lib/images/house.jpg?w=1280;960;640;400&enhanced';
import marathon from '@me/lib/images/marathon.jpg?w=682;400&enhanced';
import mensaCard from '@me/lib/images/mensa-card.jpg?w=662;400&enhanced';
import podium from '@me/lib/images/podium.jpg?w=1280;960;640;400&enhanced';
import portrait from '@me/lib/images/portrait.jpg?w=480;288&enhanced';
import pranaBasicThumb from '@me/lib/images/prana-basic.jpg?w=800;640;400&enhanced';
import pranaBasic from '@me/lib/images/prana-basic.jpg?w=1280;960;640;400&enhanced';
import pranaPsychotherapyThumb from '@me/lib/images/prana-psychotherapy.jpg?w=800;640;400&enhanced';
import pranaPsychotherapy from '@me/lib/images/prana-psychotherapy.jpg?w=1280;960;640;400&enhanced';
import reiki1Thumb from '@me/lib/images/reiki-1.jpg?w=800;640;400&enhanced';
import reiki1 from '@me/lib/images/reiki-1.jpg?w=1280;960;640;400&enhanced';
import reiki2Thumb from '@me/lib/images/reiki-2.jpg?w=800;640;400&enhanced';
import reiki2 from '@me/lib/images/reiki-2.jpg?w=1280;960;640;400&enhanced';
import runningInstructorThumb from '@me/lib/images/running-instructor.jpg?w=800;640;400&enhanced';
import runningInstructor from '@me/lib/images/running-instructor.jpg?w=1280;960;640;400&enhanced';
import technicianDiplomaThumb from '@me/lib/images/technician-diploma.jpg?w=800;640;400&enhanced';
import technicianDiploma from '@me/lib/images/technician-diploma.jpg?w=1280;960;640;400&enhanced';

export const images = {
	club,
	clubLogo,
	house,
	marathon,
	mensaCard,
	podium,
	portrait
};

/**
 * Certificate scans. The thumbnail on the page gets at most 800 px: on phones with dense
 * screens a full-width thumbnail would otherwise pull the 1280 px file (up to 260 KB).
 * The enlarged view uses the full set. Equal widths produce the same file, built once.
 */
export const scans = {
	engineerDiploma: { thumb: engineerDiplomaThumb, full: engineerDiploma },
	pranaBasic: { thumb: pranaBasicThumb, full: pranaBasic },
	pranaPsychotherapy: { thumb: pranaPsychotherapyThumb, full: pranaPsychotherapy },
	reiki1: { thumb: reiki1Thumb, full: reiki1 },
	reiki2: { thumb: reiki2Thumb, full: reiki2 },
	runningInstructor: { thumb: runningInstructorThumb, full: runningInstructor },
	technicianDiploma: { thumb: technicianDiplomaThumb, full: technicianDiploma }
};
