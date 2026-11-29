import { useNavigate } from 'react-router-dom'
import { useAppContext } from '../../state/AppContext'
import appStyles from '../../App.module.css'
import styles from './HeaderBar.module.css'
import { CiSearch, CiSettings, CiVideoOn, CiViewList } from "react-icons/ci";


export default function HeaderBar() {
	const navigate = useNavigate()
	const { isAuthenticated } = useAppContext()
	const navigateTo = (path: string) => {
		window.scrollTo(0, 0)
		navigate(path)
	}

	return (
		<header className={styles.appBar}>
			{!isAuthenticated && (
				<div className={styles.headerTitle}>
					<button className={appStyles.ghostButton} onClick={() => navigateTo('/login')} type="button">Login</button>
					<button className={appStyles.ghostButton} onClick={() => navigateTo('/register')} type="button">Sign up</button>
				</div>
			)}
			<div className={styles.headerActions}>
				<button className={appStyles.secondaryButton} onClick={() => navigateTo('/search')} type="button">
					<CiSearch aria-hidden="true" />
					<span>Search</span>
				</button>
				<button className={appStyles.secondaryButton} onClick={() => navigateTo('/movies')} type="button">
					<CiVideoOn aria-hidden="true" />
					<span>Movies</span>
				</button>
				<button className={appStyles.secondaryButton} onClick={() => navigateTo('/lists')} type="button">
					<CiViewList aria-hidden="true" />
					<span>Lists</span>
				</button>
				<button className={appStyles.secondaryButton} onClick={() => navigateTo('/settings')} type="button">
					<CiSettings aria-hidden="true" />
					<span>Settings</span>
				</button>

			</div>
		</header>
	)
}
